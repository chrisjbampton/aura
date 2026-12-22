// Responsibility: answers GET /api/nodes/{key}/usage, loading what the attribution and rollup need from the database.
using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>
/// Token usage, estimated cost and agent run times for a node and everything under it, closed items included.
/// </summary>
public static class UsageEndpoint
{
    const string AgentType = "agent";
    const string RunningStatus = "InProgress";

    public static async Task<IResult> GetUsage(AuraDbContext db, string keyOrId)
    {
        var root = await FindAsync(db, keyOrId);
        if (root == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        var childrenOf = (await db.Edges.AsNoTracking().Where(e => e.Type == ParentType)
                .Select(e => new { e.FromId, e.ToId, e.Rank }).ToListAsync())
            .GroupBy(e => e.ToId).ToDictionary(g => g.Key, g => g.OrderBy(e => e.Rank).Select(e => e.FromId).ToList());

        HashSet<int> Subtree(int top)
        {
            var seen = new HashSet<int> { top };
            var queue = new Queue<int>([top]);
            while (queue.Count > 0)
                foreach (var kid in childrenOf.GetValueOrDefault(queue.Dequeue()) ?? [])
                    if (seen.Add(kid)) queue.Enqueue(kid);
            return seen;
        }

        var ids = Subtree(root.Id);
        var now = DateTime.UtcNow;
        var rows = await db.Nodes.AsNoTracking().Where(n => ids.Contains(n.Id)).ToListAsync();
        var nodes = rows.Select(n => ToUsageNode(n, now)).ToList();
        var workItems = nodes.Where(n => !n.IsAgent).Select(n => n.Id).ToHashSet();
        var children = (childrenOf.GetValueOrDefault(root.Id) ?? [])
            .Where(workItems.Contains).Select(id => (id, Subtree(id))).ToList();

        // Claims are read from every node, not only the subtree's: a request may belong to a node elsewhere.
        var claimants = (await db.Nodes.AsNoTracking()
                .Where(n => n.Properties != null && (n.Properties.Contains("agentId") || n.Properties.Contains("session") || n.Properties.Contains("Session")))
                .Select(n => new { n.Id, n.Type, n.Properties, n.CreatedAt }).ToListAsync())
            .Select(n => UsageAttribution.Claim(n.Id, IsAgent(n.Type), ParseProperties(n.Properties), n.CreatedAt))
            .OfType<UsageClaimant>().ToList();
        var attribution = new UsageAttribution(claimants);

        var agentIds = claimants.Where(c => ids.Contains(c.NodeId)).Select(c => c.AgentId).OfType<string>().ToList();
        var sessionIds = claimants.Where(c => ids.Contains(c.NodeId)).SelectMany(c => c.SessionIds).ToList();
        var candidates = await db.ApiRequests.AsNoTracking()
            .Where(r => (r.AgentId != null && agentIds.Contains(r.AgentId)) || sessionIds.Contains(r.SessionId))
            .Select(WithoutAttributes)
            .ToListAsync();
        var owned = candidates
            .Select(r => (Request: r, Owner: attribution.OwnerOf(r)!))
            .Where(x => x.Owner != null && ids.Contains(x.Owner.NodeId))
            .ToList();

        // Unclaimed requests are only looked for while this work was going on: the table grows without end.
        var closed = root.Status != null && (await ClosedStatusesAsync(db)).Contains(root.Status);
        var began = NodeProperty.Time(ParseProperties(root.Properties), "scopeSince") ?? root.CreatedAt;
        var since = nodes.Select(n => n.Start).Append(began).Min()!.Value;
        var until = closed ? nodes.Select(n => n.End).Append(root.UpdatedAt).Max()!.Value : now;
        var unattributed = await UnattributedAsync(db, attribution, since, until);

        return Results.Ok(UsageRollup.Build(root.Key, nodes, children, owned, unattributed));
    }

    static bool IsAgent(string type) => string.Equals(type, AgentType, StringComparison.OrdinalIgnoreCase);

    /// <summary>Run time as the web UI counts it: from startedAt (or creation) to now while running, else to endedAt.</summary>
    static UsageNode ToUsageNode(Node n, DateTime now)
    {
        var properties = ParseProperties(n.Properties);
        var isAgent = IsAgent(n.Type);
        DateTime? start = null, end = null;
        if (isAgent)
        {
            start = NodeProperty.Time(properties, "startedAt") ?? n.CreatedAt;
            end = string.Equals(n.Status, RunningStatus, StringComparison.OrdinalIgnoreCase)
                ? now : NodeProperty.Time(properties, "endedAt");
        }
        return new(n.Id, n.Key, n.Type, n.Title, n.Status, isAgent, NodeProperty.Text(properties, "role"), start, end);
    }

    /// <summary>Everything but the audit JSON, which is by far the largest column.</summary>
    static readonly System.Linq.Expressions.Expression<Func<ApiRequest, ApiRequest>> WithoutAttributes = r => new ApiRequest
    {
        Id = r.Id, At = r.At, SessionId = r.SessionId, AgentId = r.AgentId, Model = r.Model, CostUsd = r.CostUsd,
        InputTokens = r.InputTokens, OutputTokens = r.OutputTokens, CacheReadTokens = r.CacheReadTokens,
        CacheCreationTokens = r.CacheCreationTokens, DurationMs = r.DurationMs
    };

    /// <summary>What no node anywhere claims, in a period: a sign that ids are not being recorded.</summary>
    static async Task<UsageTotals> UnattributedAsync(AuraDbContext db, UsageAttribution attribution, DateTime since, DateTime until)
    {
        var agents = attribution.AgentIds.ToList();
        var sessions = attribution.SessionIds.ToList();
        var sums = await db.ApiRequests
            .Where(r => r.At >= since && r.At <= until)
            .Where(r => (r.AgentId == null || !agents.Contains(r.AgentId)) && !sessions.Contains(r.SessionId))
            .GroupBy(_ => 1)
            .Select(g => new UsageTotals(g.Count(), g.Sum(r => r.CostUsd), g.Sum(r => r.InputTokens), g.Sum(r => r.OutputTokens),
                g.Sum(r => r.CacheReadTokens), g.Sum(r => r.CacheCreationTokens), g.Sum(r => r.DurationMs)))
            .ToListAsync();
        return sums.FirstOrDefault() ?? new UsageTotals();
    }
}

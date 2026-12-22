// Responsibility: sums the usage and agent run times of a node's subtree into the report that usage readers are given.
using Aura.Api.Models;

namespace Aura.Api.Services;

public sealed record UsageTotals(int Requests = 0, double CostUsd = 0, long InputTokens = 0, long OutputTokens = 0,
    long CacheReadTokens = 0, long CacheCreationTokens = 0, long ApiDurationMs = 0)
{
    public static UsageTotals Of(IEnumerable<ApiRequest> requests) => requests.Aggregate(new UsageTotals(), (t, r) => new(
        t.Requests + 1, t.CostUsd + r.CostUsd, t.InputTokens + r.InputTokens, t.OutputTokens + r.OutputTokens,
        t.CacheReadTokens + r.CacheReadTokens, t.CacheCreationTokens + r.CacheCreationTokens, t.ApiDurationMs + r.DurationMs));
}

/// <summary>A node of the subtree as the rollup needs it. Start and End are only set for agent nodes.</summary>
public sealed record UsageNode(int Id, string Key, string Type, string Title, string? Status, bool IsAgent, string? Role,
    DateTime? Start, DateTime? End)
{
    public long? WallClockMs => Start is { } s && End is { } e ? Math.Max(0, (long)(e - s).TotalMilliseconds) : null;
}

public sealed record AgentUsage(string Key, string Title, string? Role, string? Status, List<string> Models, long? WallClockMs, UsageTotals Usage);
public sealed record RoleUsage(string? Role, int Agents, long WallClockMs, UsageTotals Usage);
public sealed record RoleModelUsage(string? Role, string? Model, UsageTotals Usage);
public sealed record ChildUsage(string Key, string Type, string Title, string? Status, long AgentWallClockMs, UsageTotals Usage);

/// <summary>
/// AgentMs adds up every agent's run time (agents run side by side, so it can exceed the elapsed time); ElapsedMs is
/// from the first agent's start to the last one's end.
/// </summary>
public sealed record WallClock(long AgentMs, long? ElapsedMs, DateTime? StartedAt, DateTime? EndedAt);

public sealed record UsageReport(string Key, UsageTotals Totals, UsageTotals Orchestrator, UsageTotals UnrecordedAgents,
    List<AgentUsage> Agents, List<RoleUsage> ByRole, List<RoleModelUsage> ByRoleModel, List<ChildUsage> ByChild,
    WallClock WallClock, UsageTotals Unattributed)
{
    public string CostBasis => "Estimated by the client (Claude Code), not billed amounts";
}

public static class UsageRollup
{
    public const string OrchestratorRole = "orchestrator";
    public const string UnrecordedRole = "(no agent node)";

    /// <param name="nodes">The subtree, the node asked about included.</param>
    /// <param name="childIds">Each direct work-item child of that node, with the ids of everything under it and itself.</param>
    /// <param name="owned">The requests owned by nodes of the subtree.</param>
    public static UsageReport Build(string key, IReadOnlyList<UsageNode> nodes, IReadOnlyList<(int Id, HashSet<int> Subtree)> childIds,
        IReadOnlyList<(ApiRequest Request, UsageOwner Owner)> owned, UsageTotals unattributed)
    {
        var byId = nodes.ToDictionary(n => n.Id);
        var byOwner = owned.ToLookup(x => x.Owner.NodeId, x => x.Request);
        var agents = nodes.Where(n => n.IsAgent).ToList();

        // Who made each request, as a role: the agent's, the orchestrator's, or a subagent nobody recorded.
        string? RoleOf(UsageOwner owner) =>
            owner.Share == UsageShare.UnrecordedAgent ? UnrecordedRole
            : byId[owner.NodeId].IsAgent ? byId[owner.NodeId].Role : OrchestratorRole;

        var byRoleRequests = owned.ToLookup(x => RoleOf(x.Owner), x => x.Request);
        var roles = byRoleRequests.Select(g => g.Key).Union(agents.Select(a => a.Role))
            .Select(role => new RoleUsage(role, agents.Count(a => a.Role == role),
                agents.Where(a => a.Role == role).Sum(a => a.WallClockMs ?? 0), UsageTotals.Of(byRoleRequests[role])))
            .OrderByDescending(r => r.Usage.CostUsd).ThenBy(r => r.Role).ToList();

        var roleModels = owned.GroupBy(x => (Role: RoleOf(x.Owner), x.Request.Model))
            .Select(g => new RoleModelUsage(g.Key.Role, g.Key.Model, UsageTotals.Of(g.Select(x => x.Request))))
            .OrderByDescending(r => r.Usage.CostUsd).ThenBy(r => r.Role).ToList();

        var agentRows = agents.Select(a => new AgentUsage(a.Key, a.Title, a.Role, a.Status,
                byOwner[a.Id].Select(r => r.Model).OfType<string>().Distinct().ToList(), a.WallClockMs, UsageTotals.Of(byOwner[a.Id])))
            .ToList();

        var children = childIds.Select(c =>
        {
            var node = byId[c.Id];
            return new ChildUsage(node.Key, node.Type, node.Title, node.Status,
                agents.Where(a => c.Subtree.Contains(a.Id)).Sum(a => a.WallClockMs ?? 0),
                UsageTotals.Of(c.Subtree.SelectMany(id => byOwner[id])));
        }).ToList();

        var startedAt = agents.Min(a => a.Start);
        var endedAt = agents.Max(a => a.End);
        var wallClock = new WallClock(agents.Sum(a => a.WallClockMs ?? 0),
            startedAt is { } s && endedAt is { } e && e >= s ? (long)(e - s).TotalMilliseconds : null, startedAt, endedAt);

        return new(key,
            UsageTotals.Of(owned.Select(x => x.Request)),
            UsageTotals.Of(owned.Where(x => x.Owner.Share == UsageShare.Own && !byId[x.Owner.NodeId].IsAgent).Select(x => x.Request)),
            UsageTotals.Of(owned.Where(x => x.Owner.Share == UsageShare.UnrecordedAgent).Select(x => x.Request)),
            agentRows, roles, roleModels, children, wallClock, unattributed);
    }
}

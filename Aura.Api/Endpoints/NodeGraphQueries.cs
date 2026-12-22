using System.Text.Json;
using Aura.Api.Data;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>The node at the other end of a relation. Properties are only filled for 'links' targets (references).</summary>
public sealed record EdgePeer(string Type, int Rank, string Key, string NodeType, string Title, string? Status, JsonElement? Properties,
    string? CreatedBy);

public sealed record NodeEdges(List<EdgePeer> Out, List<EdgePeer> In)
{
    public static NodeEdges Empty => new([], []);
}

public sealed record EventSummary(string Kind, string Text, string? Author, DateTime At);

public sealed record AncestorRef(string Key, string Type, string Title, string? Status);

/// <summary>Bulk reads over the node graph: a fixed number of queries however many nodes are asked about.</summary>
public static class NodeGraphQueries
{
    public const string LinksType = "links";

    // An ancestor chain stops at (and includes) the nearest node of the first of these groups that it contains.
    static readonly string[][] ScopeTypes = [["agentic-workstream"], ["workstream", "project"]];

    /// <summary>The relations of each node in both directions, ordered by type then rank.</summary>
    public static async Task<Dictionary<int, NodeEdges>> EdgesAsync(AuraDbContext db, IReadOnlyCollection<int> ids)
    {
        var rows = await db.Edges.AsNoTracking()
            .Where(e => ids.Contains(e.FromId) || ids.Contains(e.ToId))
            .OrderBy(e => e.Type).ThenBy(e => e.Rank).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Type, e.Rank, e.FromId, e.ToId, e.CreatedBy,
                FromKey = e.From.Key, FromType = e.From.Type, FromTitle = e.From.Title, FromStatus = e.From.Status,
                ToKey = e.To.Key, ToType = e.To.Type, ToTitle = e.To.Title, ToStatus = e.To.Status,
                ToProperties = e.Type == LinksType ? e.To.Properties : null
            })
            .ToListAsync();

        var result = ids.Distinct().ToDictionary(id => id, _ => new NodeEdges([], []));
        foreach (var r in rows)
        {
            if (result.TryGetValue(r.FromId, out var from))
                from.Out.Add(new EdgePeer(r.Type, r.Rank, r.ToKey, r.ToType, r.ToTitle, r.ToStatus, ParseProperties(r.ToProperties), r.CreatedBy));
            if (result.TryGetValue(r.ToId, out var to))
                to.In.Add(new EdgePeer(r.Type, r.Rank, r.FromKey, r.FromType, r.FromTitle, r.FromStatus, null, r.CreatedBy));
        }
        return result;
    }

    /// <summary>The most recent event of each node that has one.</summary>
    public static async Task<Dictionary<int, EventSummary>> LatestEventsAsync(AuraDbContext db, IReadOnlyCollection<int> ids)
    {
        var latest = await db.Events.AsNoTracking().Where(e => ids.Contains(e.NodeId))
            .GroupBy(e => e.NodeId)
            .Select(g => g.OrderByDescending(e => e.At).ThenByDescending(e => e.Id).First())
            .ToListAsync();
        return latest.ToDictionary(e => e.NodeId, e => new EventSummary(e.Kind, e.Text, e.Author, e.At));
    }

    /// <summary>For each node, the ids of its parent, grandparent, ... up to the top of the tree, nearest first.</summary>
    public static async Task<Dictionary<int, List<int>>> ParentChainsAsync(AuraDbContext db, IReadOnlyCollection<int> ids)
    {
        var parentOf = await db.Edges.AsNoTracking().Where(e => e.Type == ParentType)
            .ToDictionaryAsync(e => e.FromId, e => e.ToId);

        List<int> ChainOf(int id)
        {
            var chain = new List<int>();
            var seen = new HashSet<int> { id };
            while (parentOf.TryGetValue(id, out id) && seen.Add(id)) chain.Add(id);
            return chain;
        }

        return ids.ToDictionary(id => id, ChainOf);
    }

    /// <summary>
    /// For each node, the ids of its parent, grandparent, ... up to and including the nearest agentic workstream, or
    /// failing that the nearest workstream or project (or the top of the tree when there is none), plus those nodes.
    /// </summary>
    public static async Task<(Dictionary<int, List<int>> Chains, Dictionary<int, (string Key, string Type, string Title, string? Status)> Nodes)>
        AncestorsAsync(AuraDbContext db, IReadOnlyCollection<int> ids)
    {
        var chains = await ParentChainsAsync(db, ids);
        var wanted = chains.Values.SelectMany(c => c).Distinct().ToList();
        var nodes = (await db.Nodes.AsNoTracking().Where(n => wanted.Contains(n.Id))
                .Select(n => new { n.Id, n.Key, n.Type, n.Title, n.Status }).ToListAsync())
            .ToDictionary(n => n.Id, n => (n.Key, n.Type, n.Title, n.Status));

        foreach (var chain in chains.Values)
        {
            var scope = ScopeTypes
                .Select(types => chain.FindIndex(id => types.Contains(nodes[id].Type, StringComparer.OrdinalIgnoreCase)))
                .FirstOrDefault(i => i >= 0, -1);
            if (scope >= 0) chain.RemoveRange(scope + 1, chain.Count - scope - 1);
        }
        return (chains, nodes);
    }
}

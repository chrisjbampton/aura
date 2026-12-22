using Aura.Api.Data;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>The descendants of a node as a nested tree, optionally with enough detail to draw a whole work page.</summary>
public static class NodeTreeEndpoint
{
    public static async Task<IResult> GetTree(AuraDbContext db, string keyOrId, int depth = 3, string relation = ParentType,
        bool includeClosed = false, bool full = false, bool edges = false, bool lastEvent = false, bool authoredEvent = false, int limit = 500)
    {
        var root = await FindAsync(db, keyOrId);
        if (root == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        depth = Math.Clamp(depth, 1, 10);
        var maxNodes = Math.Clamp(limit, 1, 5000);

        // Children are the nodes whose <relation> edge points at their parent. Load the edges once, walk in memory.
        var links = await db.Edges.AsNoTracking().Where(e => e.Type == relation).ToListAsync();
        var childrenOf = links.GroupBy(e => e.ToId).ToDictionary(g => g.Key, g => g.OrderBy(e => e.Rank).Select(e => e.FromId).ToList());

        var wanted = new List<(int Id, int Depth)>();
        var seen = new HashSet<int> { root.Id };
        var queue = new Queue<(int Id, int Depth)>();
        queue.Enqueue((root.Id, 0));
        while (queue.Count > 0 && wanted.Count < maxNodes)
        {
            var (id, d) = queue.Dequeue();
            if (d >= depth || !childrenOf.TryGetValue(id, out var kids)) continue;
            foreach (var kid in kids.Where(seen.Add))
            {
                wanted.Add((kid, d + 1));
                queue.Enqueue((kid, d + 1));
            }
        }

        var ids = wanted.Select(w => w.Id).ToList();
        var nodes = await db.Nodes.AsNoTracking().Where(n => ids.Contains(n.Id)).ToDictionaryAsync(n => n.Id);
        HashSet<string> closed = includeClosed ? new(StringComparer.OrdinalIgnoreCase) : await ClosedStatusesAsync(db);
        var now = DateTime.UtcNow;

        List<int> detailed = [root.Id, .. ids];
        var nodeEdges = edges ? await NodeGraphQueries.EdgesAsync(db, detailed) : [];
        var events = lastEvent ? await NodeGraphQueries.LatestEventsAsync(db, detailed) : [];

        var context = await NodeListContext.LoadAsync(db, [.. nodes.Values], ancestors: false, authoredEvent);

        List<object> Children(int id) => (childrenOf.GetValueOrDefault(id) ?? [])
            .Where(k => nodes.TryGetValue(k, out var kn) && (kn.Status == null || !closed.Contains(kn.Status)))
            .Select(Build).ToList();

        object Build(int id)
        {
            var n = nodes[id];
            var kids = Children(id);
            return new
            {
                n.Id, n.Key, n.Type, n.Title, n.Status, n.Priority, snoozed = n.SnoozedUntil > now,
                tags = full ? n.Tags : null,
                body = full ? n.Body : null,
                properties = full ? ParseProperties(n.Properties) : null,
                createdAt = full ? n.CreatedAt : (DateTime?)null,
                updatedAt = full ? n.UpdatedAt : (DateTime?)null,
                edges = nodeEdges.GetValueOrDefault(id),
                lastEvent = events.GetValueOrDefault(id),
                authoredEvent = context.GetValueOrDefault(id)?.AuthoredEvent,
                children = kids.Count > 0 ? kids : null
            };
        }

        return Results.Ok(new
        {
            root = new
            {
                root.Id, root.Key, root.Type, root.Title, root.Status, root.Priority,
                tags = full ? root.Tags : null,
                body = full ? root.Body : null,
                properties = full ? ParseProperties(root.Properties) : null,
                createdAt = full ? root.CreatedAt : (DateTime?)null,
                updatedAt = full ? root.UpdatedAt : (DateTime?)null,
                edges = nodeEdges.GetValueOrDefault(root.Id),
                lastEvent = events.GetValueOrDefault(root.Id)
            },
            relation, depth, truncated = wanted.Count >= maxNodes ? true : (bool?)null, children = Children(root.Id)
        });
    }
}

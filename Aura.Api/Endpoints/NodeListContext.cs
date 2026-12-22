using Aura.Api.Data;
using Aura.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

/// <summary>Optional per-node context a list can ask for; null members are omitted from the response.</summary>
public sealed record NodeContext(List<AncestorRef>? Ancestors, EventSummary? AuthoredEvent)
{
    /// <summary>Listed only because something below it matched.</summary>
    public bool? AncestorOnly { get; init; }
}

/// <summary>
/// Builds <see cref="NodeContext"/> for a page of nodes. The authored event is the latest one written by a node
/// (author = its key) on itself or on what it is working on: its ancestors up to and including the first that is
/// not of its own type (an agent's helper reports on the work item above its parent agent).
/// </summary>
public static class NodeListContext
{
    public static async Task<Dictionary<int, NodeContext>> LoadAsync(
        AuraDbContext db, IReadOnlyList<Node> nodes, bool ancestors, bool authoredEvent)
    {
        if (!ancestors && !authoredEvent) return [];
        var (chains, byId) = await NodeGraphQueries.AncestorsAsync(db, nodes.Select(n => n.Id).ToList());
        var events = authoredEvent ? await AuthoredEventsAsync(db, nodes, chains, byId) : [];

        return nodes.ToDictionary(n => n.Id, n => new NodeContext(
            ancestors
                ? chains[n.Id].Select(id => new AncestorRef(byId[id].Key, byId[id].Type, byId[id].Title, byId[id].Status)).ToList()
                : null,
            events.GetValueOrDefault(n.Id)));
    }

    static async Task<Dictionary<int, EventSummary>> AuthoredEventsAsync(
        AuraDbContext db, IReadOnlyList<Node> nodes, Dictionary<int, List<int>> chains,
        Dictionary<int, (string Key, string Type, string Title, string? Status)> byId)
    {
        // Where each node's own events are looked for.
        var places = nodes.ToDictionary(n => n.Id, n =>
        {
            var chain = chains[n.Id];
            var work = chain.FindIndex(id => !string.Equals(byId[id].Type, n.Type, StringComparison.OrdinalIgnoreCase));
            return chain.Take(work < 0 ? chain.Count : work + 1).Prepend(n.Id).ToHashSet();
        });

        var keys = nodes.Select(n => n.Key).ToList();
        var nodeIds = places.Values.SelectMany(p => p).Distinct().ToList();
        var latest = await db.Events.AsNoTracking()
            .Where(e => e.Author != null && keys.Contains(e.Author) && nodeIds.Contains(e.NodeId))
            .GroupBy(e => new { e.NodeId, e.Author })
            .Select(g => g.OrderByDescending(e => e.At).ThenByDescending(e => e.Id).First())
            .ToListAsync();
        var byAuthor = latest.ToLookup(e => e.Author!, StringComparer.OrdinalIgnoreCase);

        var result = new Dictionary<int, EventSummary>();
        foreach (var n in nodes)
            if (byAuthor[n.Key].Where(e => places[n.Id].Contains(e.NodeId)).MaxBy(e => e.At) is { } e)
                result[n.Id] = new EventSummary(e.Kind, e.Text, e.Author, e.At);
        return result;
    }
}

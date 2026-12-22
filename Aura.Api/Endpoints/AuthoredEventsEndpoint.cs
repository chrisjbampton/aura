using Aura.Api.Data;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>What a node has written: the events it is the author of, wherever they were posted (an agent's comments).</summary>
public static class AuthoredEventsEndpoint
{
    public static async Task<IResult> GetAuthored(AuraDbContext db, string keyOrId, int limit = 100)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        limit = Math.Clamp(limit, 1, 500);
        var events = await db.Events.AsNoTracking().Where(e => e.Author == node.Key)
            .OrderByDescending(e => e.At).ThenByDescending(e => e.Id).Take(limit + 1)
            .Select(e => new { e.Id, e.Kind, e.Text, e.At, NodeKey = e.Node.Key, NodeTitle = e.Node.Title })
            .ToListAsync();
        var truncated = events.Count > limit;
        if (truncated) events.RemoveAt(limit);
        return Results.Ok(new { count = events.Count, truncated = truncated ? true : (bool?)null, events });
    }
}

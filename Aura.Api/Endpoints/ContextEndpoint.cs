using Aura.Api.Data;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>
/// The effective context of a node. Its own endpoint rather than a flag on the node detail: agents want this and
/// nothing else, and it reads the whole ancestor chain, which the detail has no other use for.
/// </summary>
public static class ContextEndpoint
{
    public static async Task<IResult> GetContext(AuraDbContext db, string keyOrId)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        var chain = (await NodeGraphQueries.ParentChainsAsync(db, [node.Id]))[node.Id];
        chain.Reverse();
        chain.Add(node.Id);
        var rows = await db.Nodes.AsNoTracking().Where(n => chain.Contains(n.Id))
            .Select(n => new { n.Id, n.Key, n.Type, n.Title, n.Properties })
            .ToDictionaryAsync(n => n.Id);

        var sections = chain
            .Select(id => rows[id])
            .Select(n => (Node: n, Context: EffectiveContext.Read(n.Properties)))
            .Where(x => x.Context != null)
            .Select(x => new ContextSection(x.Node.Key, x.Node.Type, x.Node.Title, x.Context!))
            .ToList();

        var effective = EffectiveContext.From(sections);
        var preamble = effective.Sections.Count > 0 ? EffectiveContext.Precedence : null;
        return Results.Ok(new { node.Key, preamble, effective.Sections, effective.Markdown, effective.TotalChars });
    }
}

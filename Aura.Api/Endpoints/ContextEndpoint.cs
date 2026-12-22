using Aura.Api.Data;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>
/// The effective context of a node. Its own endpoint rather than a flag on the node detail: agents want this and
/// nothing else, and it reads the whole ancestor chain, which the detail has no other use for. With a role, it adds
/// what the scope's team profile gives that role (its instruction files, the step's brief, the project's facts) and the
/// guidance meant only for that role.
/// </summary>
public static class ContextEndpoint
{
    public static async Task<IResult> GetContext(AuraDbContext db, string keyOrId, string? role = null)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        var chain = (await NodeGraphQueries.ParentChainsAsync(db, [node.Id]))[node.Id];
        chain.Reverse();
        chain.Add(node.Id);
        var rows = await db.Nodes.AsNoTracking().Where(n => chain.Contains(n.Id))
            .Select(n => new { n.Id, n.Key, n.Type, n.Title, n.Properties })
            .ToDictionaryAsync(n => n.Id);

        role = string.IsNullOrWhiteSpace(role) ? null : role.Trim();
        var team = TeamBriefing.For(chain.Select(id => rows[id].Properties).ToList(), role);
        var sections = new List<ContextSection>();
        foreach (var n in chain.Select(id => rows[id]))
        {
            if (EffectiveContext.Read(n.Properties) is { } shared) sections.Add(new ContextSection(n.Key, n.Type, n.Title, shared));
            if (EffectiveContext.ReadForRole(n.Properties, team.Role) is { } forRole)
                sections.Add(new ContextSection(n.Key, n.Type, n.Title, forRole, team.Role));
        }

        var edges = await db.Edges.AsNoTracking()
            .Where(e => e.Type == EffectiveContext.InputRelation && chain.Contains(e.FromId))
            .Select(e => new { e.Id, e.FromId, e.Rank, e.To.Key, e.To.Title, e.To.Properties })
            .ToListAsync();
        var inputs = edges
            .OrderBy(e => chain.IndexOf(e.FromId)).ThenBy(e => e.Rank).ThenBy(e => e.Id)
            .Select(e => new ContextInput(e.Key, e.Title,
                EffectiveContext.Read(e.Properties, "kind"), EffectiveContext.Read(e.Properties, "url"),
                new ContextLevel(rows[e.FromId].Key, rows[e.FromId].Type, rows[e.FromId].Title)));

        var effective = EffectiveContext.From(sections, inputs, team);
        var preamble = effective.Sections.Count > 0 ? EffectiveContext.Precedence : null;
        return Results.Ok(new
        {
            node.Key, preamble, effective.Sections, effective.Inputs, effective.Markdown, effective.TotalChars,
            team.Role, team.Step, team.Instructions, team.StepBrief, team.Roles,
        });
    }
}

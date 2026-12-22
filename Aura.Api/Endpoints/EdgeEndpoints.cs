using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

public static class EdgeEndpoints
{
    public static void MapEdgeEndpoints(this WebApplication app)
    {
        app.MapGet("/api/edges", ListEdges);
        var g = app.MapGroup("/api/nodes/{keyOrId}");
        g.MapPost("/edges", AddEdge);
        g.MapDelete("/edges", RemoveEdge);
        g.MapPost("/move", MoveNode);
    }

    /// <summary>All edges (optionally of one type) as key pairs — enough for a client to draw a tree or graph.</summary>
    static async Task<IResult> ListEdges(AuraDbContext db, string? type = null)
    {
        var q = db.Edges.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(type)) q = q.Where(e => e.Type == type);
        var edges = await q.OrderBy(e => e.ToId).ThenBy(e => e.Rank)
            .Select(e => new { e.Type, from = e.From.Key, to = e.To.Key, e.Rank }).ToListAsync();
        return Results.Ok(new { count = edges.Count, edges });
    }

    record AddEdgeRequest(string Type, string Target, int? Rank = null, string? CreatedBy = null);

    /// <summary>Adds "{keyOrId} {type} {target}". Idempotent. For 'parent' the node has one parent: a new one replaces the old.</summary>
    static async Task<IResult> AddEdge(AuraDbContext db, string keyOrId, AddEdgeRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Type)) return Results.BadRequest(new { error = "type is required" });
        if (string.IsNullOrWhiteSpace(req.Target)) return Results.BadRequest(new { error = "target is required" });
        var from = await FindAsync(db, keyOrId);
        if (from == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        var to = await FindAsync(db, req.Target);
        if (to == null) return Results.NotFound(new { error = $"Node '{req.Target}' not found" });
        if (from.Id == to.Id) return Results.BadRequest(new { error = "A node cannot be related to itself" });

        var warnings = new List<string>();
        var (type, w) = await CheckVocabAsync(db, VocabEntry.KindRelation, req.Type);
        if (w != null) warnings.Add(w);
        if (type == EffectiveContext.InputRelation && to.Type is not ("doc" or "link"))
            warnings.Add($"{type} is meant to point at an artifact (a doc or link); {to.Key} is a {to.Type}");

        string? replaced = null;
        if (type == ParentType)
        {
            var previous = await db.Edges.Where(e => e.FromId == from.Id && e.Type == ParentType).Select(e => e.To.Key).FirstOrDefaultAsync();
            if (previous != null && !string.Equals(previous, to.Key, StringComparison.OrdinalIgnoreCase)) replaced = previous;
            if (await SetParentAsync(db, from, to, req.CreatedBy) is { } error) return Results.BadRequest(new { error });
            await db.SaveChangesAsync();
            return Results.Ok(new { ok = true, from = from.Key, type, to = to.Key, replacedParent = replaced, warnings = warnings.Count > 0 ? warnings : null });
        }

        var exists = await db.Edges.AnyAsync(e => e.FromId == from.Id && e.ToId == to.Id && e.Type == type);
        if (!exists)
        {
            var rank = req.Rank ?? (await db.Edges.Where(e => e.ToId == to.Id && e.Type == type).Select(e => (int?)e.Rank).MaxAsync() ?? -1) + 1;
            db.Edges.Add(new Edge { FromId = from.Id, ToId = to.Id, Type = type, Rank = rank, CreatedBy = req.CreatedBy });
            await db.SaveChangesAsync();
        }
        return Results.Ok(new { ok = true, from = from.Key, type, to = to.Key, existed = exists ? true : (bool?)null, warnings = warnings.Count > 0 ? warnings : null });
    }

    static async Task<IResult> RemoveEdge(AuraDbContext db, string keyOrId, string type, string target)
    {
        var from = await FindAsync(db, keyOrId);
        if (from == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        var to = await FindAsync(db, target);
        if (to == null) return Results.NotFound(new { error = $"Node '{target}' not found" });

        var edges = await db.Edges.Where(e => e.FromId == from.Id && e.ToId == to.Id && e.Type == type).ToListAsync();
        db.Edges.RemoveRange(edges);
        await db.SaveChangesAsync();
        return Results.Ok(new { ok = true, removed = edges.Count });
    }

    record MoveRequest(string? ParentKey = null, string? BeforeKey = null, string? By = null);

    /// <summary>
    /// Re-parents and/or reorders. ParentKey null = top level (no parent edge). BeforeKey = the sibling to insert
    /// ahead of (null = end). Sibling ranks are renumbered densely. Top-level nodes have no edge to rank, so they
    /// are not manually ordered.
    /// </summary>
    static async Task<IResult> MoveNode(AuraDbContext db, string keyOrId, MoveRequest req)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        if (string.IsNullOrWhiteSpace(req.ParentKey))
        {
            var current = await db.Edges.Where(e => e.FromId == node.Id && e.Type == ParentType).ToListAsync();
            db.Edges.RemoveRange(current);
            await db.SaveChangesAsync();
            return Results.Ok(new { ok = true, key = node.Key, parent = (string?)null });
        }

        var parent = await FindAsync(db, req.ParentKey);
        if (parent == null) return Results.NotFound(new { error = $"Node '{req.ParentKey}' not found" });
        if (await SetParentAsync(db, node, parent, req.By) is { } error) return Results.BadRequest(new { error });
        await db.SaveChangesAsync();

        var siblings = await db.Edges.Where(e => e.ToId == parent.Id && e.Type == ParentType)
            .OrderBy(e => e.Rank).ThenBy(e => e.Id).ToListAsync();
        var moving = siblings.First(e => e.FromId == node.Id);
        siblings.Remove(moving);

        var at = siblings.Count;
        if (!string.IsNullOrWhiteSpace(req.BeforeKey))
        {
            var before = await FindAsync(db, req.BeforeKey);
            var i = before == null ? -1 : siblings.FindIndex(e => e.FromId == before.Id);
            if (i >= 0) at = i;
        }
        siblings.Insert(at, moving);
        for (var i = 0; i < siblings.Count; i++) siblings[i].Rank = i;
        await db.SaveChangesAsync();

        return Results.Ok(new { ok = true, key = node.Key, parent = parent.Key, rank = moving.Rank });
    }
}

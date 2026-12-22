using Aura.Api.Data;
using Aura.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

public static class VocabEndpoints
{
    public static void MapVocabEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/vocab");
        g.MapGet("", ListVocab);
        g.MapPost("", DefineValue);
        g.MapDelete("", RemoveValue);
    }

    static async Task<IResult> ListVocab(AuraDbContext db, string? kind = null)
    {
        var q = db.Vocabulary.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(kind)) q = q.Where(v => v.Kind == kind);
        var entries = await q.OrderBy(v => v.Kind).ThenBy(v => v.AppliesTo != null).ThenBy(v => v.Sort).ThenBy(v => v.Value).ToListAsync();
        return Results.Ok(new
        {
            types = entries.Where(v => v.Kind == VocabEntry.KindType).Select(v => new { v.Value, v.Description }),
            statuses = entries.Where(v => v.Kind == VocabEntry.KindStatus).Select(v => new { v.Value, v.AppliesTo, v.Closed, v.Description }),
            relations = entries.Where(v => v.Kind == VocabEntry.KindRelation).Select(v => new { v.Value, v.Description })
        });
    }

    record DefineRequest(string Kind, string Value, string? AppliesTo = null, string? Description = null, bool? Closed = null, int? Sort = null);

    /// <summary>Adds an entry, or updates its description/closed/sort if it already exists.</summary>
    static async Task<IResult> DefineValue(AuraDbContext db, DefineRequest req)
    {
        var kind = req.Kind?.Trim().ToLowerInvariant() ?? "";
        if (!VocabEntry.Kinds.Contains(kind)) return Results.BadRequest(new { error = $"kind must be one of: {string.Join(", ", VocabEntry.Kinds)}" });
        if (string.IsNullOrWhiteSpace(req.Value)) return Results.BadRequest(new { error = "value is required" });
        if (req.Value.Trim().Length > 50) return Results.BadRequest(new { error = "value is limited to 50 characters" });
        var appliesTo = string.IsNullOrWhiteSpace(req.AppliesTo) ? null : req.AppliesTo.Trim().ToLowerInvariant();
        if (appliesTo != null && kind != VocabEntry.KindStatus) return Results.BadRequest(new { error = "appliesTo only makes sense for statuses" });

        var value = kind == VocabEntry.KindStatus ? req.Value.Trim() : req.Value.Trim().ToLowerInvariant();
        var entry = await db.Vocabulary.FirstOrDefaultAsync(v => v.Kind == kind && v.Value == value && v.AppliesTo == appliesTo);
        var created = entry == null;
        entry ??= db.Vocabulary.Add(new VocabEntry { Kind = kind, Value = value, AppliesTo = appliesTo }).Entity;
        if (req.Description != null) entry.Description = req.Description.Length == 0 ? null : req.Description;
        if (req.Closed.HasValue && kind == VocabEntry.KindStatus) entry.Closed = req.Closed.Value;
        if (req.Sort.HasValue) entry.Sort = req.Sort.Value;
        await db.SaveChangesAsync();
        return Results.Ok(new { ok = true, created, entry.Kind, entry.Value, entry.AppliesTo, entry.Closed });
    }

    static async Task<IResult> RemoveValue(AuraDbContext db, string kind, string value, string? appliesTo = null)
    {
        var at = string.IsNullOrWhiteSpace(appliesTo) ? null : appliesTo.Trim().ToLowerInvariant();
        var entries = await db.Vocabulary.Where(v => v.Kind == kind && v.Value == value && v.AppliesTo == at).ToListAsync();
        db.Vocabulary.RemoveRange(entries);
        await db.SaveChangesAsync();
        return Results.Ok(new { ok = true, removed = entries.Count });
    }

    /// <summary>First-start defaults. Only seeds an empty table, so edits and deletions are never undone.</summary>
    public static async Task SeedAsync(AuraDbContext db)
    {
        if (await db.Vocabulary.AnyAsync()) return;

        void Add(string kind, string value, string? desc = null, string? appliesTo = null, bool closed = false)
            => db.Vocabulary.Add(new VocabEntry { Kind = kind, Value = value, Description = desc, AppliesTo = appliesTo, Closed = closed, Sort = db.Vocabulary.Local.Count });

        foreach (var (v, d) in new[]
        {
            ("workstream", "A thread of work you track end to end"),
            ("agentic-workstream", "A workstream run by an AI orchestrator: one scope of the agentic process; its work, gates and agents sit under it"), ("epic", "A large body of work made of stories"),
            ("story", "A user-facing piece of work"), ("task", "A unit of work"),
            ("art", "An art request: one asset to generate, under the work that needs it"), ("defect", "A defect to investigate and fix"),
            ("bug-fix", "A bug to fix"), ("investigation", "Open-ended investigation"), ("pr-review", "A PR to review"),
            ("escalation", "A question or issue waiting on a person"),
            ("agent", "Reference: an AI agent working on its parent work item"),
            ("pr", "Reference: a pull request"), ("slack", "Reference: a Slack thread"), ("email", "Reference: an email"),
            ("meeting", "Reference: a meeting"), ("doc", "Reference: a document"), ("datadog", "Reference: a Datadog query or dashboard"),
            ("link", "Reference: any other link"),
        }) Add(VocabEntry.KindType, v, d);

        foreach (var (v, d) in new[]
        {
            ("parent", "From is a child of To (one parent per node, no cycles)"), ("blocked-by", "From is blocked by To"),
            ("related", "Symmetric — stored once"), ("links", "From references To (a reference node)"),
            ("context-input", "To is a doc or link to be read by whoever works From or anything under it"),
        }) Add(VocabEntry.KindRelation, v, d);

        foreach (var v in new[] { "Pending", "Active", "InProgress", "Waiting", "Blocked", "Escalated", "Parked" })
            Add(VocabEntry.KindStatus, v);
        Add(VocabEntry.KindStatus, "Proposed", "Suggested outside the current task and awaiting triage");
        Add(VocabEntry.KindStatus, "Done", "Finished", closed: true);
        Add(VocabEntry.KindStatus, "Failed", "Abandoned or could not be completed", closed: true);

        // Per-type example: pull requests have their own lifecycle.
        foreach (var v in new[] { "Draft", "Open" }) Add(VocabEntry.KindStatus, v, appliesTo: "pr");
        foreach (var v in new[] { "Merged", "Abandoned" }) Add(VocabEntry.KindStatus, v, appliesTo: "pr", closed: true);

        await db.SaveChangesAsync();
    }
}

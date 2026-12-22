using System.Text.Json;
using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

public static class NodeEndpoints
{
    internal const int MaxEventText = 4000;

    public static void MapNodeEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/nodes");
        g.MapGet("", ListNodes);
        g.MapGet("/counts", GetCounts);
        g.MapPost("", CreateNode);
        g.MapGet("/{keyOrId}", GetNode);
        g.MapPut("/{keyOrId}", UpdateNode);
        g.MapDelete("/{keyOrId}", DeleteNode);
        g.MapGet("/{keyOrId}/tree", NodeTreeEndpoint.GetTree);
        g.MapGet("/{keyOrId}/context", ContextEndpoint.GetContext);
        g.MapGet("/{keyOrId}/usage", UsageEndpoint.GetUsage);
        g.MapGet("/{keyOrId}/authored", AuthoredEventsEndpoint.GetAuthored);
        g.MapPost("/{keyOrId}/events", AddEvent);
        g.MapPost("/{keyOrId}/answer", AnswerEndpoint.PostAnswer);
        g.MapPost("/{keyOrId}/resume", ResumeEndpoint.Resume);
        g.MapPost("/{keyOrId}/links", AddLink);
    }

    // ---- list -------------------------------------------------------------------------------------------

    static List<string> Split(string? csv) =>
        (csv ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

    static DateTime? ParseUtc(string value) =>
        DateTime.TryParse(value, null, System.Globalization.DateTimeStyles.RoundtripKind, out var time) ? time.ToUniversalTime() : null;

    /// <summary>The nodes above those listed that are not listed themselves.</summary>
    static async Task<List<Node>> MissingAncestorsAsync(AuraDbContext db, IReadOnlyList<Node> nodes)
    {
        var listed = nodes.Select(n => n.Id).ToHashSet();
        var chains = await NodeGraphQueries.ParentChainsAsync(db, listed);
        var missing = chains.Values.SelectMany(c => c).Where(id => !listed.Contains(id)).Distinct().ToList();
        return await db.Nodes.AsNoTracking().Where(n => missing.Contains(n.Id)).ToListAsync();
    }

    static async Task<IResult> ListNodes(AuraDbContext db,
        string? type = null, string? status = null, string? excludeStatus = null, string? tag = null, string? q = null,
        string? sourceType = null, string? sourceId = null, string? syncedBefore = null,
        string? parent = null, bool roots = false, string? rel = null, string? of = null, string dir = "out",
        bool includeClosed = false, bool includeSnoozed = false, bool snoozedOnly = false,
        string? updatedSince = null, bool full = false, string? sort = null, int limit = 200,
        bool ancestors = false, bool authoredEvent = false, string? closedSince = null, bool keepAncestors = false)
    {
        var now = DateTime.UtcNow;
        IQueryable<Node> query = db.Nodes.AsNoTracking();

        var types = Split(type);
        if (types.Count > 0) query = query.Where(n => types.Contains(n.Type));

        var statuses = Split(status);
        if (statuses.Count > 0) query = query.Where(n => n.Status != null && statuses.Contains(n.Status));
        var excluded = Split(excludeStatus);
        if (excluded.Count > 0) query = query.Where(n => n.Status == null || !excluded.Contains(n.Status));

        // Closed statuses are hidden unless asked for, or unless the caller named a status explicitly.
        if (!includeClosed && statuses.Count == 0)
        {
            var closed = (await ClosedStatusesAsync(db)).ToList();
            DateTime? keepFrom = null;
            if (closedSince != null)
            {
                if (ParseUtc(closedSince) is not { } from) return Results.BadRequest(new { error = $"Invalid closedSince '{closedSince}'" });
                keepFrom = from;
            }
            // Recently closed: by when the status last changed, else (nothing recorded) by when the node was last written.
            if (closed.Count > 0)
            {
                var shown = db.Nodes.Where(n => n.Status == null || !closed.Contains(n.Status)
                    || (keepFrom != null && (db.Events.Where(ev => ev.NodeId == n.Id && ev.Kind == "status").Max(ev => (DateTime?)ev.At) ?? n.UpdatedAt) >= keepFrom));
                query = query.Where(n => shown.Any(s => s.Id == n.Id));

                // A node with no status of its own (a doc, a link, a PR) follows the node that owns it: its parent, or
                // without one the nodes that link to it. Hidden when every owner is, it does not surface on its own.
                const string links = NodeGraphQueries.LinksType;
                query = query.Where(n => n.Status != null
                    || (db.Edges.Any(e => e.FromId == n.Id && e.Type == ParentType)
                        ? db.Edges.Any(e => e.FromId == n.Id && e.Type == ParentType && shown.Any(s => s.Id == e.ToId))
                        : !db.Edges.Any(e => e.ToId == n.Id && e.Type == links)
                          || db.Edges.Any(e => e.ToId == n.Id && e.Type == links && shown.Any(s => s.Id == e.FromId))));
            }
        }

        if (snoozedOnly) query = query.Where(n => n.SnoozedUntil > now);
        else if (!includeSnoozed) query = query.Where(n => n.SnoozedUntil == null || n.SnoozedUntil <= now);

        if (!string.IsNullOrWhiteSpace(tag))
        {
            var t = "," + tag.Trim() + ",";
            query = query.Where(n => n.Tags != null && ("," + n.Tags + ",").Contains(t));
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(n => n.Title.Contains(term) || n.Key.Contains(term) || (n.Body != null && n.Body.Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(sourceType)) query = query.Where(n => n.SourceType == sourceType);
        if (!string.IsNullOrWhiteSpace(sourceId))
        {
            var ids = Split(sourceId);
            query = query.Where(n => n.SourceId != null && ids.Contains(n.SourceId));
        }

        if (syncedBefore != null)
        {
            if (!DateTime.TryParse(syncedBefore, null, System.Globalization.DateTimeStyles.RoundtripKind, out var sb))
                return Results.BadRequest(new { error = $"Invalid syncedBefore '{syncedBefore}'" });
            // "Needs sync": has a source and has never been synced, or was last synced before the cut-off.
            query = query.Where(n => n.SourceType != null && n.SourceId != null && (n.SyncedAt == null || n.SyncedAt < sb));
        }

        if (updatedSince != null)
        {
            if (ParseUtc(updatedSince) is not { } since)
                return Results.BadRequest(new { error = $"Invalid updatedSince '{updatedSince}'" });
            query = query.Where(n => n.UpdatedAt > since || db.Events.Any(ev => ev.NodeId == n.Id && ev.At > since));
        }

        Dictionary<int, int>? rankByNode = null;

        if (!string.IsNullOrWhiteSpace(parent))
        {
            var p = await FindAsync(db, parent);
            if (p == null) return Results.NotFound(new { error = $"Node '{parent}' not found" });
            rankByNode = await db.Edges.AsNoTracking().Where(e => e.Type == ParentType && e.ToId == p.Id)
                .ToDictionaryAsync(e => e.FromId, e => e.Rank);
            var childIds = rankByNode.Keys.ToList();
            query = query.Where(n => childIds.Contains(n.Id));
        }

        if (roots) query = query.Where(n => !db.Edges.Any(e => e.FromId == n.Id && e.Type == ParentType));

        if (!string.IsNullOrWhiteSpace(rel) || !string.IsNullOrWhiteSpace(of))
        {
            if (string.IsNullOrWhiteSpace(rel) || string.IsNullOrWhiteSpace(of))
                return Results.BadRequest(new { error = "rel and of must be given together" });
            var anchor = await FindAsync(db, of);
            if (anchor == null) return Results.NotFound(new { error = $"Node '{of}' not found" });
            var relType = rel.Trim();
            var related = dir.Equals("in", StringComparison.OrdinalIgnoreCase)
                ? await db.Edges.AsNoTracking().Where(e => e.Type == relType && e.ToId == anchor.Id).Select(e => e.FromId).ToListAsync()
                : await db.Edges.AsNoTracking().Where(e => e.Type == relType && e.FromId == anchor.Id).Select(e => e.ToId).ToListAsync();
            query = query.Where(n => related.Contains(n.Id));
        }

        limit = Math.Clamp(limit, 1, 1000);
        var ordered = string.Equals(sort, "updated", StringComparison.OrdinalIgnoreCase)
            ? query.OrderByDescending(n => n.UpdatedAt)
            : query.OrderBy(n => n.Priority == null).ThenBy(n => n.Priority).ThenBy(n => n.CreatedAt);
        var nodes = await ordered.Take(limit + 1).ToListAsync();
        var truncated = nodes.Count > limit;
        if (truncated) nodes.RemoveAt(nodes.Count - 1);

        if (rankByNode != null)
            nodes = nodes.OrderBy(n => rankByNode[n.Id]).ThenBy(n => n.CreatedAt).ToList();

        // Added after the limit, so that the tree above a match is always complete.
        var above = keepAncestors ? await MissingAncestorsAsync(db, nodes) : [];
        nodes.AddRange(above);

        var parentKeys = await ParentKeysAsync(db, nodes.Select(n => n.Id).ToList());
        var context = await NodeListContext.LoadAsync(db, nodes, ancestors, authoredEvent);
        foreach (var n in above)
            context[n.Id] = (context.GetValueOrDefault(n.Id) ?? new NodeContext(null, null)) with { AncestorOnly = true };
        return Results.Ok(new
        {
            count = nodes.Count,
            truncated = truncated ? true : (bool?)null,
            nodes = nodes.Select(n => full
                ? Full(n, parentKeys.GetValueOrDefault(n.Id), now, context.GetValueOrDefault(n.Id))
                : Summary(n, parentKeys.GetValueOrDefault(n.Id), now, context.GetValueOrDefault(n.Id)))
        });
    }

    // ---- get --------------------------------------------------------------------------------------------

    static async Task<object> DetailAsync(AuraDbContext db, Node node, int eventLimit)
    {
        var now = DateTime.UtcNow;
        var edges = (await NodeGraphQueries.EdgesAsync(db, [node.Id]))[node.Id];
        var eventCount = await db.Events.CountAsync(e => e.NodeId == node.Id);
        var events = await db.Events.AsNoTracking().Where(e => e.NodeId == node.Id)
            .OrderByDescending(e => e.At).ThenByDescending(e => e.Id).Take(eventLimit)
            .Select(e => new { e.Id, e.Kind, e.Text, e.Author, e.At }).ToListAsync();

        var parentKey = edges.Out.FirstOrDefault(e => e.Type == ParentType)?.Key;
        return new
        {
            node = Full(node, parentKey, now),
            edges,
            events,
            eventCount
        };
    }

    static async Task<IResult> GetNode(AuraDbContext db, string keyOrId, int eventLimit = 20)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        return Results.Ok(await DetailAsync(db, node, Math.Clamp(eventLimit, 0, 500)));
    }

    // ---- create -----------------------------------------------------------------------------------------

    record CreateNodeRequest(string Type, string Title, string? Key = null, string? Status = null, int? Priority = null,
        string? Body = null, string? Tags = null, string? SourceType = null, string? SourceId = null,
        JsonElement? Properties = null, string? ParentKey = null, DateTime? SnoozedUntil = null,
        string? Author = null, bool Silent = false);

    static IResult? ValidateKey(string key)
    {
        if (key.Length > 100) return Results.BadRequest(new { error = "Key is limited to 100 characters" });
        if (key.All(char.IsDigit)) return Results.BadRequest(new { error = "Key cannot be all digits — that is ambiguous with a numeric id" });
        if (key.Any(c => char.IsWhiteSpace(c) || c is '/' or '\\' or '?' or '#'))
            return Results.BadRequest(new { error = "Key cannot contain whitespace, '/', '\\', '?' or '#'" });
        return null;
    }

    static async Task<IResult> CreateNode(AuraDbContext db, CreateNodeRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Type)) return Results.BadRequest(new { error = "type is required" });
        if (string.IsNullOrWhiteSpace(req.Title)) return Results.BadRequest(new { error = "title is required" });
        if (req.Title.Length > 500) return Results.BadRequest(new { error = "title is limited to 500 characters" });
        if (req.Properties is { ValueKind: not JsonValueKind.Object })
            return Results.BadRequest(new { error = "properties must be a JSON object" });

        var key = string.IsNullOrWhiteSpace(req.Key) ? null : req.Key.Trim();
        if (key != null && ValidateKey(key) is { } keyError) return keyError;

        var sourceType = string.IsNullOrWhiteSpace(req.SourceType) ? null : req.SourceType.Trim();
        var sourceId = string.IsNullOrWhiteSpace(req.SourceId) ? null : req.SourceId.Trim();
        if ((sourceType == null) != (sourceId == null))
            return Results.BadRequest(new { error = "sourceType and sourceId must be given together" });

        // Idempotent create: an existing key or source returns the existing node untouched.
        var existing = await FindExistingAsync(db, key, sourceType, sourceId);
        if (existing != null) return Results.Ok(req.Silent ? Ok(existing, [], existing: true) : new { existing = true, detail = await DetailAsync(db, existing, 20) });

        var warnings = new List<string>();
        var (type, typeWarning) = await CheckVocabAsync(db, VocabEntry.KindType, req.Type);
        if (typeWarning != null) warnings.Add(typeWarning);

        string? status = null;
        if (!string.IsNullOrWhiteSpace(req.Status))
        {
            var (s, w) = await CheckVocabAsync(db, VocabEntry.KindStatus, req.Status, type);
            status = s;
            if (w != null) warnings.Add(w);
        }

        Node? parent = null;
        if (!string.IsNullOrWhiteSpace(req.ParentKey))
        {
            parent = await FindAsync(db, req.ParentKey);
            if (parent == null) return Results.BadRequest(new { error = $"Parent '{req.ParentKey}' not found" });
        }

        var tags = JoinTags(ParseTags(req.Tags));
        if (tags is { Length: > 500 }) return Results.BadRequest(new { error = "tags are limited to 500 characters" });

        var node = new Node
        {
            Key = key ?? "tmp-" + Guid.NewGuid().ToString("N"),
            Type = type, Title = req.Title.Trim(), Status = status, Priority = req.Priority is 0 ? null : req.Priority,
            Body = req.Body, Tags = tags, SourceType = sourceType, SourceId = sourceId,
            SnoozedUntil = req.SnoozedUntil?.ToUniversalTime(),
            Properties = req.Properties is { } p ? MergeProperties(null, p) : null
        };
        if (ArtifactRules.Check(node.Type, node.Properties) is { } artifactError)
            return Results.BadRequest(new { error = artifactError });

        try
        {
            await using var tx = await db.Database.BeginTransactionAsync();
            db.Nodes.Add(node);
            await db.SaveChangesAsync();
            if (key == null) node.Key = $"N-{node.Id}";
            if (parent != null && await SetParentAsync(db, node, parent, req.Author) is { } parentError)
                return Results.BadRequest(new { error = parentError });
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch (DbUpdateException)
        {
            // Lost a race with another writer creating the same key or source.
            db.ChangeTracker.Clear();
            var winner = await FindExistingAsync(db, key, sourceType, sourceId);
            if (winner == null) throw;
            return Results.Ok(Ok(winner, [], existing: true));
        }

        if (req.Silent) return Results.Ok(Ok(node, warnings, created: true));
        return Results.Ok(new { created = true, warnings = warnings.Count > 0 ? warnings : null, detail = await DetailAsync(db, node, 20) });
    }

    static async Task<Node?> FindExistingAsync(AuraDbContext db, string? key, string? sourceType, string? sourceId)
    {
        if (key != null && await db.Nodes.FirstOrDefaultAsync(n => n.Key == key) is { } byKey) return byKey;
        if (sourceType != null && sourceId != null)
            return await db.Nodes.FirstOrDefaultAsync(n => n.SourceType == sourceType && n.SourceId == sourceId);
        return null;
    }

    // ---- update -----------------------------------------------------------------------------------------

    internal record UpdateNodeRequest(string? Key = null, string? Type = null, string? Title = null, string? Status = null,
        int? Priority = null, string? Body = null, string? Tags = null, string? AddTags = null, string? RemoveTags = null,
        string? SourceType = null, string? SourceId = null, bool? MarkSynced = null, DateTime? SyncedAt = null,
        DateTime? SnoozedUntil = null, int? SnoozeDays = null, bool? Unsnooze = null,
        JsonElement? Properties = null, string? Note = null, string? Author = null,
        string? ExpectedVersion = null, bool? Silent = null, bool? CascadeDescendants = null);

    static async Task<IResult> UpdateNode(AuraDbContext db, string keyOrId, UpdateNodeRequest req)
    {
        if (req.Properties is { ValueKind: not JsonValueKind.Object })
            return Results.BadRequest(new { error = "properties must be a JSON object" });
        if (req is { Key: null, Type: null, Title: null, Status: null, Priority: null, Body: null, Tags: null, AddTags: null,
                RemoveTags: null, SourceType: null, SourceId: null, MarkSynced: null, SyncedAt: null, SnoozedUntil: null,
                SnoozeDays: null, Unsnooze: null, Properties: null, Note: null })
            return Results.BadRequest(new { error = "Nothing to update — pass at least one field" });

        byte[]? expected = null;
        if (req.ExpectedVersion != null)
        {
            try { expected = Convert.FromBase64String(req.ExpectedVersion); }
            catch (FormatException) { return Results.BadRequest(new { error = "expectedVersion must be a version string from get_node" }); }
        }

        // Without expectedVersion this is last-write-wins: a concurrent save just triggers a reload and re-apply.
        for (var attempt = 0; ; attempt++)
        {
            var node = await FindAsync(db, keyOrId);
            if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

            if (expected != null && !node.RowVersion.SequenceEqual(expected))
                return Results.Conflict(new { error = "Node changed since you read it", currentVersion = Version(node) });

            var warnings = new List<string>();
            var wasDone = IsDone(node.Status);
            if (await ApplyUpdateAsync(db, node, req, warnings) is { } error) return error;

            try
            {
                await db.SaveChangesAsync();
                // A node that just became Done (directly, or by cascade) has its story docs folder archived.
                var finished = new List<string>();
                if (IsDone(node.Status) && !wasDone) finished.Add(node.Key);
                if (req.CascadeDescendants == true) finished.AddRange(await CascadeDoneAsync(db, node, req.Author, warnings));
                else if (IsDone(node.Status) && !wasDone) await WarnOpenDescendantsAsync(db, node, warnings);
                await FileEndpoints.ArchiveNodeFoldersAsync(db, finished, warnings);
                if (req.Silent == true) return Results.Ok(Ok(node, warnings));
                return Results.Ok(new { warnings = warnings.Count > 0 ? warnings : null, detail = await DetailAsync(db, node, 20) });
            }
            catch (DbUpdateConcurrencyException)
            {
                db.ChangeTracker.Clear();
                if (expected != null || attempt >= 3)
                    return Results.Conflict(new { error = "Node changed while saving — re-read and retry" });
            }
            catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("UNIQUE constraint failed: Nodes.", StringComparison.Ordinal) == true)
            {
                return Results.Conflict(new { error = "That key or source already belongs to another node" });
            }
        }
    }

    internal static async Task<IResult?> ApplyUpdateAsync(AuraDbContext db, Node node, UpdateNodeRequest req, List<string> warnings)
    {
        var now = DateTime.UtcNow;

        if (req.Key != null)
        {
            var newKey = req.Key.Trim();
            if (ValidateKey(newKey) is { } keyError) return keyError;
            if (!string.Equals(newKey, node.Key, StringComparison.OrdinalIgnoreCase)
                && await db.Nodes.AnyAsync(n => n.Key == newKey))
                return Results.Conflict(new { error = $"Key '{newKey}' is already in use" });
            node.Key = newKey;
        }

        if (req.Type != null)
        {
            if (string.IsNullOrWhiteSpace(req.Type)) return Results.BadRequest(new { error = "type cannot be empty" });
            var (t, w) = await CheckVocabAsync(db, VocabEntry.KindType, req.Type);
            node.Type = t;
            if (w != null) warnings.Add(w);
        }

        if (req.Title != null)
        {
            if (string.IsNullOrWhiteSpace(req.Title)) return Results.BadRequest(new { error = "title cannot be empty" });
            if (req.Title.Length > 500) return Results.BadRequest(new { error = "title is limited to 500 characters" });
            node.Title = req.Title.Trim();
        }

        string? statusEvent = null;
        if (req.Status != null)
        {
            string? newStatus = null;
            if (req.Status.Trim().Length > 0)
            {
                var (s, w) = await CheckVocabAsync(db, VocabEntry.KindStatus, req.Status, node.Type);
                newStatus = s;
                if (w != null) warnings.Add(w);
            }
            if (!string.Equals(newStatus, node.Status, StringComparison.Ordinal))
            {
                statusEvent = $"{node.Status ?? "(none)"} → {newStatus ?? "(none)"}";
                node.Status = newStatus;
            }
        }

        if (req.Priority.HasValue) node.Priority = req.Priority.Value == 0 ? null : req.Priority.Value;
        if (req.Body != null) node.Body = req.Body.Length == 0 ? null : req.Body;

        if (req.Tags != null || req.AddTags != null || req.RemoveTags != null)
        {
            var tags = req.Tags != null ? ParseTags(req.Tags) : ParseTags(node.Tags);
            tags.AddRange(ParseTags(req.AddTags));
            var remove = ParseTags(req.RemoveTags).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var joined = JoinTags(tags.Where(t => !remove.Contains(t)));
            if (joined is { Length: > 500 }) return Results.BadRequest(new { error = "tags are limited to 500 characters" });
            node.Tags = joined;
        }

        if (req.SourceType != null || req.SourceId != null)
        {
            var st = req.SourceType != null ? (req.SourceType.Trim().Length == 0 ? null : req.SourceType.Trim()) : node.SourceType;
            var si = req.SourceId != null ? (req.SourceId.Trim().Length == 0 ? null : req.SourceId.Trim()) : node.SourceId;
            if ((st == null) != (si == null))
                return Results.BadRequest(new { error = "sourceType and sourceId must be set or cleared together" });
            node.SourceType = st;
            node.SourceId = si;
        }

        if (req.SyncedAt.HasValue) node.SyncedAt = req.SyncedAt.Value.ToUniversalTime();
        else if (req.MarkSynced == true) node.SyncedAt = now;

        if (req.Unsnooze == true) node.SnoozedUntil = null;
        else if (req.SnoozedUntil.HasValue) node.SnoozedUntil = req.SnoozedUntil.Value.ToUniversalTime();
        else if (req.SnoozeDays.HasValue)
        {
            if (req.SnoozeDays.Value < 1) return Results.BadRequest(new { error = "snoozeDays must be at least 1 (use snoozedUntil for a precise time)" });
            node.SnoozedUntil = now.AddDays(req.SnoozeDays.Value);
        }

        if (req.Properties is { } patch) node.Properties = MergeProperties(node.Properties, patch);
        if (ArtifactRules.Check(node.Type, node.Properties) is { } artifactError)
            return Results.BadRequest(new { error = artifactError });

        var note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim();
        if (note is { Length: > MaxEventText }) return Results.BadRequest(new { error = $"note is limited to {MaxEventText} characters" });
        if (statusEvent != null)
            db.Events.Add(new NodeEvent { NodeId = node.Id, Kind = "status", Text = note == null ? statusEvent : $"{statusEvent} — {note}", Author = req.Author, At = now });
        else if (note != null)
            db.Events.Add(new NodeEvent { NodeId = node.Id, Kind = "note", Text = note, Author = req.Author, At = now });

        node.UpdatedAt = now;
        return null;
    }

    /// <summary>
    /// Mirrors the web UI's "Mark descendants as Done?" prompt: when <paramref name="node"/> is Done, sets every
    /// parent-descendant that is not already in a closed status (Done, Merged, Failed, ...) to Done. Runs after the
    /// node's own save; the outcome is reported through <paramref name="warnings"/>.
    /// </summary>
    static bool IsDone(string? status) => string.Equals(status, "Done", StringComparison.OrdinalIgnoreCase);

    /// <summary>Every parent-descendant of <paramref name="node"/> that is not already in a closed status.</summary>
    static async Task<List<Node>> OpenDescendantsAsync(AuraDbContext db, Node node)
    {
        var kids = (await db.Edges.AsNoTracking().Where(e => e.Type == ParentType).Select(e => new { e.FromId, e.ToId }).ToListAsync())
            .ToLookup(e => e.ToId, e => e.FromId);
        var seen = new HashSet<int> { node.Id };
        var queue = new Queue<int>([node.Id]);
        while (queue.Count > 0)
            foreach (var k in kids[queue.Dequeue()])
                if (seen.Add(k)) queue.Enqueue(k);
        seen.Remove(node.Id);
        if (seen.Count == 0) return [];

        var closed = await ClosedStatusesAsync(db);
        return (await db.Nodes.Where(n => seen.Contains(n.Id)).ToListAsync())
            .Where(n => n.Status == null || !closed.Contains(n.Status)).ToList();
    }

    /// <summary>
    /// When a node has just become Done and was not asked to cascade, tells the caller about its open descendants so
    /// an agent can ask the user, then repeat the update with cascadeDescendants=true.
    /// </summary>
    static async Task WarnOpenDescendantsAsync(AuraDbContext db, Node node, List<string> warnings)
    {
        var open = await OpenDescendantsAsync(db, node);
        if (open.Count == 0) return;
        var list = string.Join(", ", open.Take(15).Select(d => $"{d.Key} ({d.Status ?? "no status"})"));
        var more = open.Count > 15 ? $" and {open.Count - 15} more" : "";
        warnings.Add($"{node.Key} is Done but has {open.Count} open descendant(s): {list}{more}. They were left unchanged. " +
                     "Ask the user whether to mark them Done too; if yes, repeat update_node with cascadeDescendants=true.");
    }

    /// <summary>Returns the keys of the descendants it set to Done.</summary>
    static async Task<List<string>> CascadeDoneAsync(AuraDbContext db, Node node, string? author, List<string> warnings)
    {
        const string done = "Done";
        if (!IsDone(node.Status))
        {
            warnings.Add("cascadeDescendants ignored: it only applies when the node's status is Done");
            return [];
        }

        var open = await OpenDescendantsAsync(db, node);
        if (open.Count == 0) return [];

        var now = DateTime.UtcNow;
        foreach (var d in open)
        {
            db.Events.Add(new NodeEvent { NodeId = d.Id, Kind = "status", Text = $"{d.Status ?? "(none)"} → {done} — parent {node.Key} marked Done", Author = author, At = now });
            d.Status = done;
            d.UpdatedAt = now;
        }

        try
        {
            await db.SaveChangesAsync();
            warnings.Add($"Also set {open.Count} open descendant(s) to Done: {string.Join(", ", open.Select(d => d.Key))}");
            return open.Select(d => d.Key).ToList();
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            warnings.Add("Descendants were NOT updated: a node changed while saving — retry the update with cascadeDescendants");
            return [];
        }
    }

    // ---- delete -----------------------------------------------------------------------------------------

    static async Task<IResult> DeleteNode(AuraDbContext db, string keyOrId)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        // Outgoing edges and events cascade in the database; incoming edges must be removed explicitly.
        var incoming = await db.Edges.Where(e => e.ToId == node.Id).ToListAsync();
        var outgoing = await db.Edges.CountAsync(e => e.FromId == node.Id);
        db.Edges.RemoveRange(incoming);
        db.Nodes.Remove(node);
        await db.SaveChangesAsync();
        return Results.Ok(new { ok = true, node.Key, edgesRemoved = incoming.Count + outgoing });
    }

    // ---- events -----------------------------------------------------------------------------------------

    record AddEventRequest(string Text, string? Kind = null, string? Author = null, bool Silent = false);

    static async Task<IResult> AddEvent(AuraDbContext db, string keyOrId, AddEventRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Text)) return Results.BadRequest(new { error = "text is required" });
        if (req.Text.Length > MaxEventText) return Results.BadRequest(new { error = $"text is limited to {MaxEventText} characters" });
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        var now = DateTime.UtcNow;
        var ev = new NodeEvent
        {
            NodeId = node.Id, Text = req.Text.Trim(), Author = req.Author, At = now,
            Kind = string.IsNullOrWhiteSpace(req.Kind) ? "note" : req.Kind.Trim().ToLowerInvariant()
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync();
        // Bump UpdatedAt without going through the tracked row, so a note never conflicts with a concurrent edit.
        await db.Nodes.Where(n => n.Id == node.Id).ExecuteUpdateAsync(s => s.SetProperty(n => n.UpdatedAt, now));

        return Results.Ok(req.Silent ? new { ok = true, node.Key, eventId = ev.Id } : new { ok = true, node.Key, eventId = ev.Id, ev.Kind, ev.Text, ev.Author, ev.At });
    }

    // ---- links (reference nodes) -----------------------------------------------------------------------

    record AddLinkRequest(string Type, string Title, string? Url = null, string? SourceType = null, string? SourceId = null,
        string? Status = null, string? Relation = null, string? Author = null, string? Kind = null);

    /// <summary>The reference's own properties: where it points and what sort of artifact it is.</summary>
    static string? ReferenceProperties(string? existing, AddLinkRequest req)
    {
        var patch = new Dictionary<string, string>();
        if (req.Url != null) patch["url"] = req.Url;
        if (!string.IsNullOrWhiteSpace(req.Kind)) patch["kind"] = req.Kind.Trim();
        return patch.Count == 0 ? existing : MergeProperties(existing, JsonSerializer.SerializeToElement(patch));
    }

    static async Task<IResult> AddLink(AuraDbContext db, string keyOrId, AddLinkRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Type)) return Results.BadRequest(new { error = "type is required (pr, slack, email, meeting, doc, ...)" });
        if (string.IsNullOrWhiteSpace(req.Title)) return Results.BadRequest(new { error = "title is required" });
        var owner = await FindAsync(db, keyOrId);
        if (owner == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });

        var warnings = new List<string>();
        var (type, tw) = await CheckVocabAsync(db, VocabEntry.KindType, req.Type);
        if (tw != null) warnings.Add(tw);
        var (relation, rw) = await CheckVocabAsync(db, VocabEntry.KindRelation, string.IsNullOrWhiteSpace(req.Relation) ? "links" : req.Relation);
        if (rw != null) warnings.Add(rw);

        var sourceType = string.IsNullOrWhiteSpace(req.SourceType) ? type : req.SourceType.Trim();
        var sourceId = string.IsNullOrWhiteSpace(req.SourceId) ? req.Url?.Trim() : req.SourceId.Trim();
        if (string.IsNullOrEmpty(sourceId)) return Results.BadRequest(new { error = "Provide sourceId or url so the reference can be de-duplicated" });

        string? status = null;
        if (!string.IsNullOrWhiteSpace(req.Status))
        {
            var (s, sw) = await CheckVocabAsync(db, VocabEntry.KindStatus, req.Status, type);
            status = s;
            if (sw != null) warnings.Add(sw);
        }

        var created = false;
        var refNode = await db.Nodes.FirstOrDefaultAsync(n => n.SourceType == sourceType && n.SourceId == sourceId);
        await using var tx = await db.Database.BeginTransactionAsync();
        if (refNode == null)
        {
            refNode = new Node
            {
                Key = "tmp-" + Guid.NewGuid().ToString("N"), Type = type, Title = req.Title.Trim(), Status = status,
                SourceType = sourceType, SourceId = sourceId,
                Properties = ReferenceProperties(null, req)
            };
            db.Nodes.Add(refNode);
            await db.SaveChangesAsync();
            refNode.Key = $"N-{refNode.Id}";
            created = true;
        }
        else
        {
            refNode.Title = req.Title.Trim();
            if (status != null) refNode.Status = status;
            refNode.Properties = ReferenceProperties(refNode.Properties, req);
            refNode.UpdatedAt = DateTime.UtcNow;
        }

        var linked = false;
        if (owner.Id != refNode.Id && !await db.Edges.AnyAsync(e => e.FromId == owner.Id && e.ToId == refNode.Id && e.Type == relation))
        {
            db.Edges.Add(new Edge { FromId = owner.Id, ToId = refNode.Id, Type = relation, CreatedBy = req.Author });
            linked = true;
        }

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(new
        {
            ok = true, owner = owner.Key, @ref = new { refNode.Id, refNode.Key, refNode.Type, refNode.Title, created },
            relation, linked, warnings = warnings.Count > 0 ? warnings : null
        });
    }

    // ---- counts -----------------------------------------------------------------------------------------

    static async Task<IResult> GetCounts(AuraDbContext db)
    {
        var all = await db.Nodes.AsNoTracking().Select(n => new { n.Type, n.Status }).ToListAsync();
        var byType = all.GroupBy(n => n.Type).OrderBy(g => g.Key).ToDictionary(
            g => g.Key,
            g =>
            {
                var d = g.GroupBy(n => n.Status ?? "(none)").ToDictionary(sg => sg.Key, sg => sg.Count());
                d["total"] = g.Count();
                return d;
            });
        var totals = all.GroupBy(n => n.Status ?? "(none)").ToDictionary(g => g.Key, g => g.Count());
        totals["total"] = all.Count;
        return Results.Ok(new { byType, totals, closedStatuses = (await ClosedStatusesAsync(db)).Order() });
    }
}

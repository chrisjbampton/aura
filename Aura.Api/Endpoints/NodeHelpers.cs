using System.Text.Json;
using System.Text.Json.Nodes;
using Aura.Api.Data;
using Aura.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

public static class NodeHelpers
{
    public const string ParentType = "parent";

    /// <summary>Finds a node by numeric id or by key (case-insensitive).</summary>
    public static async Task<Node?> FindAsync(AuraDbContext db, string keyOrId)
    {
        keyOrId = keyOrId.Trim();
        if (keyOrId.Length > 0 && keyOrId.All(char.IsDigit) && int.TryParse(keyOrId, out var id))
            return await db.Nodes.FirstOrDefaultAsync(n => n.Id == id);
        return await db.Nodes.FirstOrDefaultAsync(n => n.Key == keyOrId);
    }

    public static string Version(Node n) => Convert.ToBase64String(n.RowVersion);

    // ---- vocabulary (soft: canonicalises case, never rejects) -------------------------------------------

    /// <summary>
    /// Returns the value spelled as the vocabulary spells it, plus a warning if it is not known. A status is
    /// known when it is global (AppliesTo null) or belongs to <paramref name="appliesTo"/>. When the vocabulary
    /// has no entries of that kind at all there is nothing to compare against, so no warning is raised.
    /// </summary>
    public static async Task<(string Value, string? Warning)> CheckVocabAsync(
        AuraDbContext db, string kind, string value, string? appliesTo = null)
    {
        value = value.Trim();
        var entries = await db.Vocabulary.AsNoTracking().Where(v => v.Kind == kind).ToListAsync();
        if (entries.Count == 0) return (value, null);

        var applicable = kind == VocabEntry.KindStatus
            ? entries.Where(v => v.AppliesTo == null || string.Equals(v.AppliesTo, appliesTo, StringComparison.OrdinalIgnoreCase)).ToList()
            : entries;

        var match = applicable.FirstOrDefault(v => string.Equals(v.Value, value, StringComparison.OrdinalIgnoreCase));
        if (match != null) return (match.Value, null);

        // Types and relation types are conventionally lower-case; statuses keep the caller's spelling.
        var stored = kind == VocabEntry.KindStatus ? value : value.ToLowerInvariant();
        var known = string.Join(", ", applicable.Select(v => v.Value).Distinct(StringComparer.OrdinalIgnoreCase).Order());
        var scope = kind == VocabEntry.KindStatus && appliesTo != null ? $" for type '{appliesTo}'" : "";
        return (stored, $"'{value}' is not a known {kind}{scope}. Known: {known}. Saved as given — use define_value to add it.");
    }

    // ---- tags -------------------------------------------------------------------------------------------

    public static List<string> ParseTags(string? tags) =>
        (tags ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    public static string? JoinTags(IEnumerable<string> tags)
    {
        var joined = string.Join(',', tags.Distinct(StringComparer.OrdinalIgnoreCase));
        return joined.Length == 0 ? null : joined;
    }

    // ---- properties (JSON merge patch) ------------------------------------------------------------------

    /// <summary>RFC 7386-style merge: objects merge recursively, null removes a key, anything else replaces.</summary>
    public static string? MergeProperties(string? existing, JsonElement patch)
    {
        var target = string.IsNullOrWhiteSpace(existing) ? new JsonObject() : JsonNode.Parse(existing)!.AsObject();
        Merge(target, JsonNode.Parse(patch.GetRawText())!.AsObject());
        return target.Count == 0 ? null : target.ToJsonString();
    }

    static void Merge(JsonObject target, JsonObject patch)
    {
        foreach (var (key, value) in patch.ToList())
        {
            if (value is null) target.Remove(key);
            else if (value is JsonObject po && target[key] is JsonObject to) Merge(to, po);
            else target[key] = value.DeepClone();
        }
    }

    public static JsonElement? ParseProperties(string? properties) =>
        string.IsNullOrWhiteSpace(properties) ? null : JsonSerializer.Deserialize<JsonElement>(properties);

    // ---- edges ------------------------------------------------------------------------------------------

    /// <summary>Walks up parent edges from <paramref name="newParent"/>; reaching <paramref name="node"/> means a cycle.</summary>
    public static async Task<bool> WouldCycleAsync(AuraDbContext db, int nodeId, int newParentId)
    {
        var parentOf = await db.Edges.AsNoTracking().Where(e => e.Type == ParentType)
            .ToDictionaryAsync(e => e.FromId, e => e.ToId);
        for (int? cur = newParentId; cur != null;)
        {
            if (cur == nodeId) return true;
            cur = parentOf.TryGetValue(cur.Value, out var next) ? next : null;
        }
        return false;
    }

    /// <summary>
    /// Makes <paramref name="parent"/> the one parent of <paramref name="node"/> (replacing any other), appended
    /// last among its siblings. Returns an error message, or null on success. Caller saves.
    /// </summary>
    public static async Task<string?> SetParentAsync(AuraDbContext db, Node node, Node parent, string? by)
    {
        if (node.Id == parent.Id) return "A node cannot be its own parent";
        if (await WouldCycleAsync(db, node.Id, parent.Id)) return $"{parent.Key} is a descendant of {node.Key} — that would create a cycle";

        var current = await db.Edges.Where(e => e.FromId == node.Id && e.Type == ParentType).ToListAsync();
        if (current.Count == 1 && current[0].ToId == parent.Id) return null;
        db.Edges.RemoveRange(current);

        var maxRank = await db.Edges.Where(e => e.ToId == parent.Id && e.Type == ParentType)
            .Select(e => (int?)e.Rank).MaxAsync() ?? -1;
        db.Edges.Add(new Edge { FromId = node.Id, ToId = parent.Id, Type = ParentType, Rank = maxRank + 1, CreatedBy = by });
        return null;
    }

    // ---- shaping ----------------------------------------------------------------------------------------

    public static object Summary(Node n, string? parentKey, DateTime now, NodeContext? context = null) => new
    {
        n.Id, n.Key, n.Type, n.Title, n.Status, n.Priority, n.Tags,
        n.SourceType, n.SourceId, n.SyncedAt, n.SnoozedUntil,
        snoozed = n.SnoozedUntil > now,
        parent = parentKey,
        ancestors = context?.Ancestors,
        authoredEvent = context?.AuthoredEvent,
        ancestorOnly = context?.AncestorOnly,
        n.CreatedAt, n.UpdatedAt, version = Version(n)
    };

    public static object Full(Node n, string? parentKey, DateTime now, NodeContext? context = null) => new
    {
        n.Id, n.Key, n.Type, n.Title, n.Status, n.Priority, n.Tags, n.Body,
        n.SourceType, n.SourceId, n.SyncedAt, n.SnoozedUntil,
        snoozed = n.SnoozedUntil > now,
        parent = parentKey,
        properties = ParseProperties(n.Properties),
        ancestors = context?.Ancestors,
        authoredEvent = context?.AuthoredEvent,
        ancestorOnly = context?.AncestorOnly,
        n.CreatedAt, n.UpdatedAt, version = Version(n)
    };

    public static async Task<HashSet<string>> ClosedStatusesAsync(AuraDbContext db) =>
        (await db.Vocabulary.AsNoTracking().Where(v => v.Kind == VocabEntry.KindStatus && v.Closed)
            .Select(v => v.Value).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);

    public static async Task<Dictionary<int, string>> ParentKeysAsync(AuraDbContext db, IReadOnlyCollection<int> nodeIds) =>
        await db.Edges.AsNoTracking()
            .Where(e => e.Type == ParentType && nodeIds.Contains(e.FromId))
            .Select(e => new { e.FromId, e.To.Key })
            .ToDictionaryAsync(e => e.FromId, e => e.Key);

    public static object Ok(Node n, List<string> warnings, bool created = false, bool existing = false) => new
    {
        ok = true, n.Id, n.Key, version = Version(n),
        created = created ? true : (bool?)null,
        existing = existing ? true : (bool?)null,
        warnings = warnings.Count > 0 ? warnings : null
    };
}

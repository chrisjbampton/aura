// Responsibility: what a scope's team profile (its 'profile' property, the project's resolved Aura team) hands an
// agent of one role on one step: the instruction files to read, the step's brief and the project's facts. Aura never
// reads project folders; the orchestrator copies the resolved profile onto the scope, and this only reads that copy.
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>A file of instructions an agent reads for its role or step: where it is and what it is. Never its text:
/// instructions live in the project's files, and the scope's team profile only says where.</summary>
public sealed record ContextInstruction(string Path, string? From, string? What);

/// <summary>The part of an agent's context that comes from the scope's team profile.</summary>
public sealed record TeamBriefing(
    string? Role, string? Step, string? StepTitle, IReadOnlyList<ContextInstruction> Instructions, string? StepBrief,
    string? Project, IReadOnlyList<string> Roles)
{
    /// <summary>The scope property that holds the resolved team.</summary>
    public const string ProfileProperty = "profile";

    /// <summary>On a work item (or an ancestor up to its goal): the outline step it is, and the outline.</summary>
    public const string StepProperty = "step";
    public const string OutlineProperty = "outline";

    /// <summary>On a step node: the role that works it.</summary>
    public const string RoleProperty = "role";

    public static readonly TeamBriefing None = new(null, null, null, [], null, null, []);

    /// <summary>Facts are read by agents, not put in a page: keep quotes, ampersands and angle brackets as they are.</summary>
    static readonly JsonSerializerOptions Readable = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    /// <summary>Project facts worth handing every agent, in the order they are listed.</summary>
    static readonly string[] ProjectFacts =
        ["project", "person", "repo", "docs", "process", "reviews", "worktrees", "branches", "commands", "locks", "limits", "tools"];

    /// <param name="chain">Properties of the scope down to the item, broadest first.</param>
    /// <param name="role">The role asked for; when null, the role of the nearest step node.</param>
    public static TeamBriefing For(IReadOnlyList<string?> chain, string? role)
    {
        using var profileDoc = Nearest(chain, ProfileProperty, JsonValueKind.Object, out var profile);
        using var stepDoc = Nearest(chain, StepProperty, JsonValueKind.String, out var stepValue, out var stepNode);
        var step = stepValue.ValueKind == JsonValueKind.String ? stepValue.GetString() : null;
        string? outline = null;
        if (stepNode.ValueKind == JsonValueKind.Object)
        {
            if (role == null && stepNode.TryGetProperty(RoleProperty, out var r) && r.ValueKind == JsonValueKind.String) role = r.GetString();
            if (stepNode.TryGetProperty(OutlineProperty, out var o) && o.ValueKind == JsonValueKind.String) outline = o.GetString();
        }
        if (profile.ValueKind != JsonValueKind.Object) return None with { Role = role, Step = step };

        var instructions = new List<ContextInstruction>();
        var roles = new List<string>();
        if (profile.TryGetProperty("roles", out var roleMap) && roleMap.ValueKind == JsonValueKind.Object)
        {
            foreach (var entry in roleMap.EnumerateObject()) roles.Add(entry.Name);
            if (role != null && roleMap.TryGetProperty(role, out var roleEntry)) instructions.AddRange(Files(roleEntry));
        }

        string? stepTitle = null, brief = null;
        if (step != null && outline != null && profile.TryGetProperty("outlines", out var outlines)
            && outlines.ValueKind == JsonValueKind.Object && outlines.TryGetProperty(outline, out var o2)
            && o2.TryGetProperty("steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
        {
            foreach (var s in steps.EnumerateArray())
            {
                if (!s.TryGetProperty("id", out var id) || id.GetString() != step) continue;
                stepTitle = s.TryGetProperty("title", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : null;
                brief = s.TryGetProperty("brief", out var b) && b.ValueKind == JsonValueKind.String ? b.GetString() : null;
                instructions.AddRange(Files(s));
            }
        }
        var unique = instructions.DistinctBy(i => i.Path, StringComparer.OrdinalIgnoreCase).ToList();
        return new TeamBriefing(role, step, stepTitle, unique, brief, ProjectFactsOf(profile), roles);
    }

    /// <summary>The nearest node in the chain (item first) with the property, and that node's properties.</summary>
    static JsonDocument? Nearest(IReadOnlyList<string?> chain, string name, JsonValueKind kind, out JsonElement value)
        => Nearest(chain, name, kind, out value, out _);

    static JsonDocument? Nearest(IReadOnlyList<string?> chain, string name, JsonValueKind kind, out JsonElement value, out JsonElement node)
    {
        for (var i = chain.Count - 1; i >= 0; i--)
        {
            if (string.IsNullOrWhiteSpace(chain[i])) continue;
            var doc = JsonDocument.Parse(chain[i]!);
            if (doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty(name, out var v) && v.ValueKind == kind)
            {
                value = v;
                node = doc.RootElement;
                return doc;
            }
            doc.Dispose();
        }
        value = default;
        node = default;
        return null;
    }

    static IEnumerable<ContextInstruction> Files(JsonElement owner)
    {
        if (!owner.TryGetProperty("instructions", out var list) || list.ValueKind != JsonValueKind.Array) yield break;
        foreach (var f in list.EnumerateArray())
        {
            if (f.ValueKind == JsonValueKind.String) yield return new ContextInstruction(f.GetString()!, null, null);
            else if (f.ValueKind == JsonValueKind.Object && f.TryGetProperty("path", out var p) && p.ValueKind == JsonValueKind.String)
                yield return new ContextInstruction(p.GetString()!, Str(f, "from"), Str(f, "what"));
        }
    }

    static string? Str(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>The project's facts as a markdown list; nested objects inline as JSON.</summary>
    static string? ProjectFactsOf(JsonElement profile)
    {
        var text = new StringBuilder();
        foreach (var name in ProjectFacts)
        {
            if (!profile.TryGetProperty(name, out var v) || v.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) continue;
            text.Append("- ").Append(name).Append(": ")
                .Append(v.ValueKind == JsonValueKind.String ? v.GetString() : JsonSerializer.Serialize(v, Readable)).Append('\n');
        }
        var commit = Str(profile, "commit");
        if (commit != null) text.Append("- profile read at commit: ").Append(commit).Append('\n');
        return text.Length == 0 ? null : text.ToString().TrimEnd();
    }
}

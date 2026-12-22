using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>One node's own guidance, as part of what is handed to an agent working at or below it. Role is set when
/// the guidance is meant only for one role (the node's 'contextFor').</summary>
public sealed record ContextSection(string Key, string Type, string Title, string Context, string? Role = null);

/// <summary>The node an input was set on.</summary>
public sealed record ContextLevel(string Key, string Type, string Title);

/// <summary>An artifact to read before working the node. Only where it is: the reader opens the file itself.</summary>
public sealed record ContextInput(string Key, string Title, string? Kind, string? Target, ContextLevel From);

/// <summary>
/// What is handed to the agent that works a node: the instruction files for its role and step (from the scope's team
/// profile), the step's brief, the 'context' property of each ancestor from the top down and then the node's own (with
/// any 'contextFor' meant for the role), the artifacts set as inputs at any of those levels, and the project's facts.
/// Holds the one rendering of it as a document, so agents and people see the same thing.
/// </summary>
public sealed record EffectiveContext(
    IReadOnlyList<ContextSection> Sections, IReadOnlyList<ContextInput> Inputs, string Markdown, int TotalChars)
{
    public const string Property = "context";

    /// <summary>Guidance meant for one role: an object of role name to markdown.</summary>
    public const string RoleProperty = "contextFor";

    /// <summary>The relation from a work item to an artifact it, and everything under it, is to read.</summary>
    public const string InputRelation = "context-input";

    /// <summary>How to read levels that disagree. Heads every document that has any context.</summary>
    public const string Precedence = "Where two levels disagree, the nearer one wins: an item over its epic, an epic over its scope.";

    /// <summary>Heads the instructions list.</summary>
    public const string InstructionsNote = "Read these files in order before you start. A later file adds to or overrides an earlier one; the Context below overrides them all.";

    /// <summary>The node's own context, or null when it has none.</summary>
    public static string? Read(string? properties) => Read(properties, Property);

    /// <summary>A non-blank string property, or null.</summary>
    public static string? Read(string? properties, string name)
    {
        if (string.IsNullOrWhiteSpace(properties)) return null;
        using var doc = JsonDocument.Parse(properties);
        return Text(doc.RootElement, name);
    }

    /// <summary>The node's guidance for one role, or null.</summary>
    public static string? ReadForRole(string? properties, string? role)
    {
        if (role == null || string.IsNullOrWhiteSpace(properties)) return null;
        using var doc = JsonDocument.Parse(properties);
        return doc.RootElement.TryGetProperty(RoleProperty, out var map) && map.ValueKind == JsonValueKind.Object
            ? Text(map, role) : null;
    }

    static string? Text(JsonElement obj, string name)
    {
        if (obj.ValueKind != JsonValueKind.Object || !obj.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String) return null;
        var text = value.GetString()!.Trim();
        return text.Length == 0 ? null : text;
    }

    /// <param name="broadestFirst">The sections in the order they are to be read.</param>
    /// <param name="inputs">Broadest level first; an artifact set at several levels is listed once, at the broadest.</param>
    public static EffectiveContext From(IReadOnlyList<ContextSection> broadestFirst, IEnumerable<ContextInput> inputs)
        => From(broadestFirst, inputs, TeamBriefing.None);

    /// <param name="team">The instructions, step brief and project facts from the scope's team profile.</param>
    public static EffectiveContext From(IReadOnlyList<ContextSection> broadestFirst, IEnumerable<ContextInput> inputs, TeamBriefing team)
    {
        var unique = inputs.DistinctBy(i => i.Key, StringComparer.OrdinalIgnoreCase).ToList();
        var guidance = broadestFirst.Select(Heading).ToList();
        if (guidance.Count > 0) guidance.Insert(0, Precedence);
        if (unique.Count > 0) guidance.Add("## Inputs\n\n" + string.Join("\n", unique.Select(Line)));
        // The person writes the guidance: only it counts towards the length warning, not the lists the profile adds.
        var totalChars = string.Join("\n\n", guidance).Length;

        var blocks = new List<string>();
        if (team.Instructions.Count > 0)
            blocks.Add($"## Instructions{(team.Role == null ? "" : $" for the {team.Role}")}\n\n{InstructionsNote}\n\n"
                       + string.Join("\n", team.Instructions.Select((f, i) => $"{i + 1}. {f.Path}{Describe(f)}")));
        if (team.StepBrief != null) blocks.Add($"## Step: {team.StepTitle ?? team.Step}\n\n{team.StepBrief}");
        blocks.AddRange(guidance);
        if (team.Project != null) blocks.Add("## Project\n\n" + team.Project);
        return new EffectiveContext(broadestFirst, unique, string.Join("\n\n", blocks), totalChars);
    }

    static string Heading(ContextSection s) => s.Role == null
        ? $"## Context from {s.Type} {s.Key}: {s.Title}\n\n{s.Context}"
        : $"## Context for the {s.Role} from {s.Type} {s.Key}: {s.Title}\n\n{s.Context}";

    static string Describe(ContextInstruction f) =>
        f.What == null && f.From == null ? "" : $" ({string.Join(", ", new[] { f.What, f.From }.Where(x => x != null))})";

    static string Line(ContextInput i) =>
        $"- {i.Key}: {i.Title}{(i.Kind == null ? "" : $" ({i.Kind})")}: {i.Target ?? "no path or URL"} (from {i.From.Type} {i.From.Key})";
}

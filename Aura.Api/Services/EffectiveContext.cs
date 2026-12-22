using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>One node's own guidance, as part of what is handed to an agent working at or below it.</summary>
public sealed record ContextSection(string Key, string Type, string Title, string Context);

/// <summary>The node an input was set on.</summary>
public sealed record ContextLevel(string Key, string Type, string Title);

/// <summary>An artifact to read before working the node. Only where it is: the reader opens the file itself.</summary>
public sealed record ContextInput(string Key, string Title, string? Kind, string? Target, ContextLevel From);

/// <summary>
/// What is handed to the agent that works a node: the 'context' property of each ancestor from the top down, then the
/// node's own, and the artifacts set as inputs at any of those levels. Holds the one rendering of it as a document, so
/// agents and people see the same thing.
/// </summary>
public sealed record EffectiveContext(
    IReadOnlyList<ContextSection> Sections, IReadOnlyList<ContextInput> Inputs, string Markdown, int TotalChars)
{
    public const string Property = "context";

    /// <summary>The relation from a work item to an artifact it, and everything under it, is to read.</summary>
    public const string InputRelation = "context-input";

    /// <summary>How to read levels that disagree. Heads every document that has any context.</summary>
    public const string Precedence = "Where two levels disagree, the nearer one wins: an item over its epic, an epic over its scope.";

    /// <summary>The node's own context, or null when it has none.</summary>
    public static string? Read(string? properties) => Read(properties, Property);

    /// <summary>A non-blank string property, or null.</summary>
    public static string? Read(string? properties, string name)
    {
        if (string.IsNullOrWhiteSpace(properties)) return null;
        using var doc = JsonDocument.Parse(properties);
        if (!doc.RootElement.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String) return null;
        var text = value.GetString()!.Trim();
        return text.Length == 0 ? null : text;
    }

    /// <param name="broadestFirst">The sections in the order they are to be read.</param>
    /// <param name="inputs">Broadest level first; an artifact set at several levels is listed once, at the broadest.</param>
    public static EffectiveContext From(IReadOnlyList<ContextSection> broadestFirst, IEnumerable<ContextInput> inputs)
    {
        var unique = inputs.DistinctBy(i => i.Key, StringComparer.OrdinalIgnoreCase).ToList();
        var blocks = broadestFirst.Select(s => $"## Context from {s.Type} {s.Key}: {s.Title}\n\n{s.Context}").ToList();
        if (blocks.Count > 0) blocks.Insert(0, Precedence);
        if (unique.Count > 0) blocks.Add("## Inputs\n\n" + string.Join("\n", unique.Select(Line)));
        var markdown = string.Join("\n\n", blocks);
        return new EffectiveContext(broadestFirst, unique, markdown, markdown.Length);
    }

    static string Line(ContextInput i) =>
        $"- {i.Key}: {i.Title}{(i.Kind == null ? "" : $" ({i.Kind})")}: {i.Target ?? "no path or URL"} (from {i.From.Type} {i.From.Key})";
}

using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>One node's own guidance, as part of what is handed to an agent working at or below it.</summary>
public sealed record ContextSection(string Key, string Type, string Title, string Context);

/// <summary>
/// The guidance handed to the agent that works a node: the 'context' property of each ancestor from the top down,
/// then the node's own. Holds the one rendering of it as a document, so agents and people see the same thing.
/// </summary>
public sealed record EffectiveContext(IReadOnlyList<ContextSection> Sections, string Markdown, int TotalChars)
{
    public const string Property = "context";

    /// <summary>How to read levels that disagree. Heads every document that has any context.</summary>
    public const string Precedence = "Where two levels disagree, the nearer one wins: an item over its epic, an epic over its scope.";

    /// <summary>The node's own context, or null when it has none.</summary>
    public static string? Read(string? properties)
    {
        if (string.IsNullOrWhiteSpace(properties)) return null;
        using var doc = JsonDocument.Parse(properties);
        if (!doc.RootElement.TryGetProperty(Property, out var value) || value.ValueKind != JsonValueKind.String) return null;
        var text = value.GetString()!.Trim();
        return text.Length == 0 ? null : text;
    }

    /// <param name="broadestFirst">The sections in the order they are to be read.</param>
    public static EffectiveContext From(IReadOnlyList<ContextSection> broadestFirst)
    {
        var blocks = broadestFirst.Select(s => $"## Context from {s.Type} {s.Key}: {s.Title}\n\n{s.Context}").ToList();
        if (blocks.Count > 0) blocks.Insert(0, Precedence);
        var markdown = string.Join("\n\n", blocks);
        return new EffectiveContext(broadestFirst, markdown, markdown.Length);
    }
}

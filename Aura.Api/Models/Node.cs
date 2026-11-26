namespace Aura.Api.Models;

/// <summary>
/// The single entity of the data model. A task, workstream, epic, PR reference, etc. is a Node whose
/// <see cref="Type"/> says what it is. Anything type-specific lives in <see cref="Properties"/>.
/// </summary>
public class Node
{
    public int Id { get; set; }

    /// <summary>Human identifier, unique: a Jira key (PLAT-250), HUB-&lt;slug&gt;, or N-&lt;id&gt; when none is given.</summary>
    public string Key { get; set; } = string.Empty;

    public string Type { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;

    /// <summary>Free text, checked softly against the vocabulary.</summary>
    public string? Status { get; set; }
    public int? Priority { get; set; }
    public string? Body { get; set; }

    /// <summary>Comma-separated, no spaces.</summary>
    public string? Tags { get; set; }

    /// <summary>Where this node came from (e.g. jira, github-pr). Unique together with <see cref="SourceId"/>.</summary>
    public string? SourceType { get; set; }
    public string? SourceId { get; set; }

    /// <summary>When the node was last refreshed from its source.</summary>
    public DateTime? SyncedAt { get; set; }

    /// <summary>Hidden from lists while in the future. Reappears on its own — nothing flips a status.</summary>
    public DateTime? SnoozedUntil { get; set; }

    /// <summary>Type-specific fields as a JSON object.</summary>
    public string? Properties { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public byte[] RowVersion { get; set; } = [];

    public List<NodeEvent> Events { get; set; } = [];
}

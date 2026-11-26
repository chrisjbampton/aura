namespace Aura.Api.Models;

/// <summary>
/// A known node type, status, or relation type. Advisory only: unknown values are accepted with a warning.
/// </summary>
public class VocabEntry
{
    public const string KindType = "type";
    public const string KindStatus = "status";
    public const string KindRelation = "relation";
    public static readonly string[] Kinds = [KindType, KindStatus, KindRelation];

    public int Id { get; set; }
    public string Kind { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;

    /// <summary>Statuses only: the node type this status belongs to. Null = applies to every type.</summary>
    public string? AppliesTo { get; set; }
    public string? Description { get; set; }

    /// <summary>Statuses only: nodes in a closed status are hidden from lists and counts unless asked for.</summary>
    public bool Closed { get; set; }
    public int Sort { get; set; }
}

namespace Aura.Api.Models;

/// <summary>Append-only history attached to a node: notes, comments, and automatic status changes.</summary>
public class NodeEvent
{
    public int Id { get; set; }
    public int NodeId { get; set; }
    public Node Node { get; set; } = null!;

    /// <summary>note, comment, status, ...</summary>
    public string Kind { get; set; } = "note";
    public string Text { get; set; } = string.Empty;
    public string? Author { get; set; }
    public DateTime At { get; set; } = DateTime.UtcNow;
}

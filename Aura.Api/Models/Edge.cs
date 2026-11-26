namespace Aura.Api.Models;

/// <summary>
/// A directed relation read as "From &lt;Type&gt; To": parent = From is a child of To; blocked-by = From is
/// blocked by To; links = From references To; related = symmetric (stored once).
/// </summary>
public class Edge
{
    public int Id { get; set; }
    public int FromId { get; set; }
    public Node From { get; set; } = null!;
    public int ToId { get; set; }
    public Node To { get; set; } = null!;
    public string Type { get; set; } = string.Empty;

    /// <summary>Manual order among edges of the same type pointing at the same To (e.g. siblings under a parent).</summary>
    public int Rank { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

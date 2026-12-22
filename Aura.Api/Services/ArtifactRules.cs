// Responsibility: the shape an artifact reference node (type 'doc' or 'link') must have for the web UI to open it.
using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>
/// An artifact says where it is in its <c>url</c> property: an http(s) address or a file's full path. Agents that make
/// the node by hand sometimes put the location under another name, which leaves the artifact listed with nothing to
/// open, so those writes are refused with an error that says how to fix them.
/// </summary>
public static class ArtifactRules
{
    public const string UrlProperty = "url";

    static readonly HashSet<string> ArtifactTypes = new(StringComparer.OrdinalIgnoreCase) { "doc", "link" };

    /// <summary>Names an agent might use for the location instead of <see cref="UrlProperty"/>.</summary>
    static readonly string[] MisnamedLocations = ["path", "filePath", "file", "href", "location", "uri"];

    public static bool IsArtifact(string? type) => type != null && ArtifactTypes.Contains(type);

    /// <summary>The error to refuse a node with, or null when it is fine.</summary>
    public static string? Check(string? type, string? properties)
    {
        if (!IsArtifact(type) || properties == null) return null;
        using var doc = JsonDocument.Parse(properties);
        JsonElement props = doc.RootElement;
        if (NodeProperty.Text(props, UrlProperty) != null) return null;
        var misnamed = MisnamedLocations.FirstOrDefault(name => NodeProperty.Text(props, name) != null);
        return misnamed == null ? null
            : $"A '{type}' artifact gives its location in the '{UrlProperty}' property, not '{misnamed}': the web UI only opens '{UrlProperty}'. " +
              "Prefer add_link(<node that produced it>, type, title, url=<http(s) address or full file path>, kind=...).";
    }
}

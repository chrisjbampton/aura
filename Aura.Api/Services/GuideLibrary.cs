// Responsibility: the guides built into Aura (how-tos and references shipped with the plugin), read from the
// resources embedded at build time: the manifest (plugin/guides.json) and each guide's Markdown.
using System.Reflection;
using System.Text.Json;

namespace Aura.Api.Services;

public record GuideInfo(string Slug, string Title, string Summary);

public record Guide(string Slug, string Title, string Summary, string Markdown);

public sealed class GuideLibrary
{
    const string Prefix = "Guides/";
    readonly IReadOnlyList<Guide> _guides;

    public GuideLibrary(ILogger<GuideLibrary> log) => _guides = Load(typeof(GuideLibrary).Assembly, log);

    public IReadOnlyList<GuideInfo> List() => _guides.Select(g => new GuideInfo(g.Slug, g.Title, g.Summary)).ToList();

    public Guide? Get(string slug) => _guides.FirstOrDefault(g => string.Equals(g.Slug, slug, StringComparison.OrdinalIgnoreCase));

    static IReadOnlyList<Guide> Load(Assembly assembly, ILogger log)
    {
        var manifest = Read(assembly, Prefix + "guides.json");
        if (manifest == null) { log.LogWarning("No guides manifest is embedded"); return []; }

        var guides = new List<Guide>();
        using var doc = JsonDocument.Parse(manifest);
        foreach (var entry in doc.RootElement.GetProperty("guides").EnumerateArray())
        {
            var slug = entry.GetProperty("slug").GetString()!;
            var file = entry.GetProperty("file").GetString()!;
            var markdown = Read(assembly, Prefix + file);
            if (markdown == null) { log.LogWarning("Guide {Slug}: {File} is not embedded", slug, file); continue; }
            var summary = entry.TryGetProperty("summary", out var s) ? s.GetString() ?? "" : "";
            guides.Add(new Guide(slug, TitleOf(markdown) ?? slug, summary, markdown));
        }
        return guides;
    }

    /// <summary>The text of the first level-one heading, without Markdown code marks.</summary>
    static string? TitleOf(string markdown) =>
        markdown.Split('\n').Select(l => l.TrimEnd('\r')).FirstOrDefault(l => l.StartsWith("# "))?[2..].Replace("`", "").Trim();

    static string? Read(Assembly assembly, string name)
    {
        using var stream = assembly.GetManifestResourceStream(name);
        if (stream == null) return null;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}

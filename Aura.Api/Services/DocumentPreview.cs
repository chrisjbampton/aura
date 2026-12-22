using Aura.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Services;

/// <summary>Why a preview was refused, as an HTTP status and a message.</summary>
public sealed record PreviewRefusal(int Status, string Error);

public sealed record PreviewFile(string Path, string ContentType);

/// <summary>The types one preview endpoint serves, and how large a file of them may be.</summary>
public sealed record PreviewKind(IReadOnlyDictionary<string, string> ContentTypes, long MaxBytes);

/// <summary>
/// Read-only access to documents under the folders the user has allowed. Everything is refused unless the file,
/// after following any links, is inside one of those folders and is of a previewable type and size.
/// </summary>
public static class DocumentPreview
{
    public const string RootsKey = "docs.previewRoots";

    /// <summary>Text and images: inert, so they are safe to serve from Aura's own origin.</summary>
    public static readonly PreviewKind Documents = new(new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".md"] = "text/markdown; charset=utf-8", [".markdown"] = "text/markdown; charset=utf-8",
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg",
        [".gif"] = "image/gif", [".webp"] = "image/webp",
    }, 10 * 1024 * 1024);

    /// <summary>Pages that run scripts: only ever served sandboxed. Larger, since their images are embedded.</summary>
    public static readonly PreviewKind Html = new(new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8", [".htm"] = "text/html; charset=utf-8",
    }, 50 * 1024 * 1024);

    static StringComparison PathComparison =>
        OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;

    public static async Task<List<string>> LoadRootsAsync(AuraDbContext db)
    {
        var value = await db.Settings.AsNoTracking().Where(s => s.Key == RootsKey).Select(s => s.Value).FirstOrDefaultAsync();
        return Parse(value);
    }

    /// <summary>The stored form: one folder per line.</summary>
    static List<string> Parse(string? value) =>
        (value ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

    public static string Serialize(IEnumerable<string> roots) =>
        string.Join('\n', roots.Select(r => r.Trim()).Where(r => r.Length > 0).Distinct());

    public static (PreviewFile? File, PreviewRefusal? Refusal) Resolve(
        IReadOnlyList<string> roots, string? requested, PreviewKind kind)
    {
        static (PreviewFile?, PreviewRefusal?) Refuse(int status, string error) => (null, new PreviewRefusal(status, error));

        if (string.IsNullOrWhiteSpace(requested)) return Refuse(400, "path is required");
        if (requested.Contains('\0') || !Path.IsPathFullyQualified(requested)) return Refuse(400, "path must be a full (absolute) path");
        if (requested.Split('/', '\\').Contains("..")) return Refuse(400, "path must not contain '..'");
        // A colon past the drive letter names an alternate data stream on Windows.
        if (OperatingSystem.IsWindows() && requested.LastIndexOf(':') > 1) return Refuse(400, "Invalid path");

        var full = Path.GetFullPath(requested);
        const string outside = "path is not under an allowed document root (see the Settings page)";
        // Checked on the text first, so nothing outside the roots is ever touched on disk.
        if (!roots.Any(r => IsUnder(full, Path.GetFullPath(r)))) return Refuse(403, outside);

        if (!kind.ContentTypes.TryGetValue(Path.GetExtension(full), out var contentType))
            return Refuse(415, $"Only {string.Join(", ", kind.ContentTypes.Keys)} files can be previewed here");

        try
        {
            if (!File.Exists(full)) return Refuse(404, "File not found");
            var real = RealPath(full);
            // And again after following links, so a link inside a root cannot lead out of it.
            if (!roots.Any(r => IsUnder(real, RealPath(Path.GetFullPath(r))))) return Refuse(403, outside);
            if (!kind.ContentTypes.ContainsKey(Path.GetExtension(real))) return Refuse(415, "The link target cannot be previewed");
            if (new FileInfo(real).Length > kind.MaxBytes) return Refuse(413, $"File is larger than {kind.MaxBytes / 1024 / 1024} MB");
            return (new PreviewFile(real, contentType), null);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return Refuse(404, "File cannot be read");
        }
    }

    static bool IsUnder(string path, string root) =>
        path.StartsWith(Path.EndsInDirectorySeparator(root) ? root : root + Path.DirectorySeparatorChar, PathComparison);

    /// <summary>The path with every symbolic link or junction along it followed.</summary>
    static string RealPath(string path, int depth = 0)
    {
        var current = Path.GetPathRoot(path)!;
        foreach (var part in path[current.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries))
        {
            current = Path.Combine(current, part);
            FileSystemInfo info = Directory.Exists(current) ? new DirectoryInfo(current) : new FileInfo(current);
            if (info.LinkTarget == null) continue;
            if (depth > 16) throw new IOException("Too many levels of links");
            var target = info.ResolveLinkTarget(true) ?? throw new IOException("Broken link");
            current = RealPath(Path.GetFullPath(target.FullName), depth + 1);
        }
        return current;
    }
}

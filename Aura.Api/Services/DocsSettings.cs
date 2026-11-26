using Aura.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Services;

/// <summary>Where the work-item docs live. Both are null until the user configures them on the Settings page.</summary>
public sealed record DocsRoots(string? WorkItems, string? Archive)
{
    public bool Configured => WorkItems != null && Directory.Exists(WorkItems);
}

public static class DocsSettings
{
    public const string WorkItemsKey = "docs.workItemsRoot";
    public const string ArchiveKey = "docs.archiveRoot";

    public static async Task<DocsRoots> LoadAsync(AuraDbContext db)
    {
        var values = await db.Settings.AsNoTracking()
            .Where(s => s.Key == WorkItemsKey || s.Key == ArchiveKey)
            .ToDictionaryAsync(s => s.Key, s => s.Value);
        var work = Normalize(values.GetValueOrDefault(WorkItemsKey));
        var archive = Normalize(values.GetValueOrDefault(ArchiveKey)) ?? DefaultArchive(work);
        return new DocsRoots(work, archive);
    }

    /// <summary>Sibling folder named "&lt;root&gt;-archive" (C:\docs\story becomes C:\docs\story-archive).</summary>
    public static string? DefaultArchive(string? workItems)
    {
        if (workItems == null) return null;
        var trimmed = workItems.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var parent = Path.GetDirectoryName(trimmed);
        return parent == null ? null : Path.Combine(parent, Path.GetFileName(trimmed) + "-archive");
    }

    static string? Normalize(string? path) => string.IsNullOrWhiteSpace(path) ? null : path.Trim();

    /// <summary>Validates a user-entered folder. Returns an error message or null.</summary>
    public static string? Validate(string? path, bool mustExist)
    {
        if (string.IsNullOrWhiteSpace(path)) return null;
        var p = path.Trim();
        if (!Path.IsPathFullyQualified(p)) return $"'{p}' must be a full (absolute) path";
        if (mustExist && !Directory.Exists(p)) return $"Folder does not exist: {p}";
        return null;
    }

    /// <summary>
    /// Resolves folder/file names under a root, refusing anything that would leave it (separators, "..", symlinks
    /// pointing elsewhere). Returns null when the name is unsafe.
    /// </summary>
    public static string? SafeJoin(string root, params string[] parts)
    {
        foreach (var part in parts)
            if (string.IsNullOrWhiteSpace(part) || part.Contains("..") || part.Contains('/') || part.Contains('\\') || part.Contains('\0'))
                return null;
        var full = Path.GetFullPath(Path.Combine([root, .. parts]));
        var rootFull = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!full.StartsWith(rootFull, OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal))
            return null;
        // A symlink inside the root must not lead outside it.
        var target = File.Exists(full) ? new FileInfo(full).ResolveLinkTarget(true)?.FullName
            : Directory.Exists(full) ? new DirectoryInfo(full).ResolveLinkTarget(true)?.FullName : null;
        if (target != null && !target.StartsWith(rootFull, OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal))
            return null;
        return full;
    }
}

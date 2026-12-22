using System.Text.RegularExpressions;
using Aura.Api.Data;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

public static class FileEndpoints
{
    private static readonly Regex FolderPattern = new(
        @"^(\d+)-(defect|story|task|pr-review|pr-update|bug-fix|escalation)-(.+)$",
        RegexOptions.Compiled);

    // Old folder convention put a work-item type in front of the key (story-PLAT-881-..., defect-450628-...).
    private static readonly Regex LegacyTypePrefix = new(
        @"^(defect|story|task|bug-fix|pr-review|pr-update|escalation|spike)-", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    /// <summary>Finds the node a folder belongs to: the longest leading run of '-' separated parts that is a node key.</summary>
    static (string Key, string Type, string Title, string? Status)? MatchNode(
        string folder, Dictionary<string, (string Key, string Type, string Title, string? Status)> byKey)
    {
        var parts = LegacyTypePrefix.Replace(folder, "").Split('-');
        for (var n = parts.Length; n >= 1; n--)
            if (byKey.TryGetValue(string.Join('-', parts.Take(n)), out var node)) return node;
        return null;
    }

    static async Task<Dictionary<string, (string Key, string Type, string Title, string? Status)>> LoadNodeKeysAsync(AuraDbContext db) =>
        (await db.Nodes.AsNoTracking().Select(n => new { n.Key, n.Type, n.Title, n.Status }).ToListAsync())
            .ToDictionary(n => n.Key, n => (n.Key, n.Type, n.Title, n.Status), StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Moves a story folder into story-archive. Returns an error message, or null on success. Never overwrites:
    /// an existing folder of the same name in the archive is an error.
    /// </summary>
    const string NotConfigured = "The docs folder is not configured (or does not exist) - set it on the Settings page";

    static string? ArchiveFolder(DocsRoots roots, string folder)
    {
        if (!roots.Configured || roots.Archive == null) return NotConfigured;
        var src = DocsSettings.SafeJoin(roots.WorkItems!, folder);
        var dest = DocsSettings.SafeJoin(roots.Archive, folder);
        if (src == null || dest == null) return "Invalid folder name";
        if (!Directory.Exists(src)) return $"Folder not found: {folder}";
        if (Directory.Exists(dest) || File.Exists(dest)) return $"{folder} already exists in story-archive";
        try
        {
            Directory.CreateDirectory(roots.Archive);
            Directory.Move(src, dest);
            return null;
        }
        catch (Exception ex)
        {
            // Typically a file in the folder is open in another program.
            return $"Could not move {folder}: {ex.Message}";
        }
    }

    /// <summary>
    /// Archives the story folders that belong to any of <paramref name="nodeKeys"/> (a folder belongs to a node when
    /// it matches by key, as in the Docs list). Never throws: the outcome is reported through <paramref name="warnings"/>
    /// so a filesystem problem cannot fail the node update that triggered it.
    /// </summary>
    public static async Task ArchiveNodeFoldersAsync(AuraDbContext db, ICollection<string> nodeKeys, List<string> warnings)
    {
        try
        {
            var roots = await DocsSettings.LoadAsync(db);
            if (nodeKeys.Count == 0 || !roots.Configured) return;
            var byKey = await LoadNodeKeysAsync(db);
            var keys = nodeKeys.ToHashSet(StringComparer.OrdinalIgnoreCase);
            var moved = new List<string>();
            foreach (var dir in Directory.GetDirectories(roots.WorkItems!))
            {
                var folder = Path.GetFileName(dir);
                if (MatchNode(folder, byKey) is not { } node || !keys.Contains(node.Key)) continue;
                if (ArchiveFolder(roots, folder) is { } error) warnings.Add($"Story folder not archived: {error}");
                else moved.Add(folder);
            }
            if (moved.Count > 0) warnings.Add($"Archived story folder(s) to story-archive: {string.Join(", ", moved)}");
        }
        catch (Exception ex)
        {
            warnings.Add($"Story folder archiving failed: {ex.Message}");
        }
    }

    static async Task<IResult> ArchiveWorkItemFolder(AuraDbContext db, string folder)
    {
        var error = ArchiveFolder(await DocsSettings.LoadAsync(db), folder);
        if (error == null) return Results.Ok(new { archived = folder });
        return error.StartsWith("Invalid", StringComparison.Ordinal) || error == NotConfigured ? Results.BadRequest(new { error })
            : error.StartsWith("Folder not found", StringComparison.Ordinal) ? Results.NotFound(new { error })
            : Results.Conflict(new { error });
    }

    public static void MapFileEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/files");
        g.MapGet("/workitems", ListWorkItems);
        g.MapGet("/workitems/{folder}/{filename}", ServeWorkItemFile);
        g.MapPost("/workitems/{folder}/open", OpenWorkItemFolder);
        g.MapPost("/workitems/{folder}/archive", ArchiveWorkItemFolder);
    }

    static async Task<IResult> ListWorkItems(AuraDbContext db)
    {
        var roots = await DocsSettings.LoadAsync(db);
        if (!roots.Configured)
            return Results.Ok(Array.Empty<object>());

        var byKey = await LoadNodeKeysAsync(db);

        var dirs = Directory.GetDirectories(roots.WorkItems!)
            .OrderBy(d => d)
            .ToArray();

        var result = dirs.Select(dir =>
        {
            var folder = Path.GetFileName(dir)!;
            var files = Directory.GetFiles(dir)
                .Select(Path.GetFileName)
                .Where(f => f != null)
                .Order()
                .ToArray();

            var m = FolderPattern.Match(folder);
            int? numericId = m.Success && int.TryParse(m.Groups[1].Value, out var n) ? n : null;
            string? taskType = m.Success ? m.Groups[2].Value : null;
            string descSlug = m.Success ? m.Groups[3].Value : folder;

            var node = MatchNode(folder, byKey);
            return new
            {
                folder, numericId, taskType, descSlug, files,
                nodeKey = node?.Key, nodeType = node?.Type, nodeTitle = node?.Title, nodeStatus = node?.Status
            };
        }).ToArray();

        return Results.Ok(result);
    }

    static async Task<IResult> ServeWorkItemFile(AuraDbContext db, HttpResponse response, string folder, string filename)
    {
        var roots = await DocsSettings.LoadAsync(db);
        if (!roots.Configured) return Results.BadRequest(new { error = NotConfigured });

        var filePath = DocsSettings.SafeJoin(roots.WorkItems!, folder, filename);
        if (filePath == null) return Results.BadRequest(new { error = "Invalid path" });
        // Archived folders keep serving, so existing links to their files don't break.
        if (!File.Exists(filePath) && roots.Archive != null) filePath = DocsSettings.SafeJoin(roots.Archive, folder, filename);
        if (filePath == null || !File.Exists(filePath))
            return Results.NotFound(new { error = $"File not found: {folder}/{filename}" });

        var ext = Path.GetExtension(filename).ToLowerInvariant();
        var contentType = ext switch
        {
            ".html" or ".htm" => "text/html",
            ".md" => "text/markdown",
            ".json" => "application/json",
            ".txt" => "text/plain",
            _ => "application/octet-stream"
        };

        // Nothing here may be read as a type it is not named as, and a page never gets Aura's origin.
        response.Headers.XContentTypeOptions = "nosniff";
        if (contentType == "text/html") SandboxedHtml.Protect(response);

        return Results.Stream(File.OpenRead(filePath), contentType);
    }

    static async Task<IResult> OpenWorkItemFolder(AuraDbContext db, string folder)
    {
        var roots = await DocsSettings.LoadAsync(db);
        if (!roots.Configured) return Results.BadRequest(new { error = NotConfigured });
        var path = DocsSettings.SafeJoin(roots.WorkItems!, folder);
        if (path == null) return Results.BadRequest(new { error = "Invalid folder name" });
        if (!Directory.Exists(path)) return Results.NotFound(new { error = $"Folder not found: {folder}" });
        return FolderOpener.Open(path) is { } error ? Results.Problem(error) : Results.Ok(new { opened = path });
    }
}

using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

public static class SettingsEndpoints
{
    public static void MapSettingsEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/settings");
        g.MapGet("", GetSettings);
        g.MapPut("", PutSettings);
    }

    record SettingsRequest(string? WorkItemsRoot = null, string? ArchiveRoot = null, string[]? PreviewRoots = null,
        string? UserName = null, string? ResumeCommand = null);

    static async Task<IResult> GetSettings(AuraDbContext db, IConfiguration config)
    {
        var roots = await DocsSettings.LoadAsync(db);
        return Results.Ok(new
        {
            userName = await UserName.LoadAsync(db),
            resumeCommand = await ResumeCommand.TemplateAsync(db),
            resumeCommandDefault = ResumeCommand.DefaultTemplate,
            docs = new
            {
                workItemsRoot = roots.WorkItems ?? "",
                archiveRoot = roots.Archive ?? "",
                workItemsExists = roots.WorkItems != null && Directory.Exists(roots.WorkItems),
                archiveIsDefault = !await db.Settings.AnyAsync(s => s.Key == DocsSettings.ArchiveKey && s.Value != null && s.Value != ""),
                previewRoots = await DocumentPreview.LoadRootsAsync(db)
            },
            // Read-only: these are set outside the UI (they need a restart).
            runtime = new
            {
                platform = OperatingSystem.IsWindows() ? "windows" : OperatingSystem.IsMacOS() ? "macos" : "linux",
                databasePath = AuraDatabase.ResolvePath(config["Database:Path"]),
                urls = config["Urls"] ?? "http://127.0.0.1:5100",
                version = typeof(SettingsEndpoints).Assembly.GetName().Version?.ToString(3)
            }
        });
    }

    /// <summary>Sets the settings. A null field is left alone; an empty string (or empty list) clears it.</summary>
    static async Task<IResult> PutSettings(AuraDbContext db, IConfiguration config, SettingsRequest req)
    {
        if (DocsSettings.Validate(req.WorkItemsRoot, mustExist: true) is { } e1) return Results.BadRequest(new { error = e1 });
        // The archive folder is created on first use, so it need not exist yet.
        if (DocsSettings.Validate(req.ArchiveRoot, mustExist: false) is { } e2) return Results.BadRequest(new { error = e2 });

        foreach (var root in req.PreviewRoots ?? [])
            if (DocsSettings.Validate(root, mustExist: true) is { } e3) return Results.BadRequest(new { error = e3 });

        if (req.UserName?.Trim().Length > 100) return Results.BadRequest(new { error = "The name is limited to 100 characters" });
        if (ResumeCommand.ValidateTemplate(req.ResumeCommand) is { } e4) return Results.BadRequest(new { error = e4 });

        async Task Set(string key, string? value)
        {
            if (value == null) return;
            var row = await db.Settings.FindAsync(key);
            if (string.IsNullOrWhiteSpace(value)) { if (row != null) db.Settings.Remove(row); return; }
            if (row == null) db.Settings.Add(new Setting { Key = key, Value = value.Trim() });
            else row.Value = value.Trim();
        }
        await Set(DocsSettings.WorkItemsKey, req.WorkItemsRoot);
        await Set(DocsSettings.ArchiveKey, req.ArchiveRoot);
        await Set(DocumentPreview.RootsKey, req.PreviewRoots == null ? null : DocumentPreview.Serialize(req.PreviewRoots));
        await Set(UserName.Key, req.UserName);
        await Set(ResumeCommand.TemplateKey, req.ResumeCommand);
        await db.SaveChangesAsync();
        return await GetSettings(db, config);
    }
}

using System.Text.Json;
using System.Text.Json.Serialization;
using Aura.Api.Data;
using Aura.Api.Services;

namespace Aura.Api.Endpoints;

public static class TransferEndpoints
{
    // Same options as Aura.Transfer so the CLI and the UI read each other's files.
    static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        PropertyNameCaseInsensitive = true
    };

    public static void MapTransferEndpoints(this WebApplication app)
    {
        app.MapGet("/api/export", ExportAll);
        app.MapPost("/api/import", ImportAll).DisableAntiforgery();
    }

    static async Task<IResult> ExportAll(AuraDbContext db)
    {
        var file = await DataTransfer.ExportAsync(db);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(file, Json);
        return Results.File(bytes, "application/json", $"aura-export-{DateTime.UtcNow:yyyyMMdd-HHmmss}.json");
    }

    /// <summary>Body is an export file. Without replace=true it refuses a database that already has nodes.</summary>
    static async Task<IResult> ImportAll(HttpRequest request, AuraDbContext db, bool replace = false)
    {
        ExportFile? file;
        try { file = await JsonSerializer.DeserializeAsync<ExportFile>(request.Body, Json); }
        catch (JsonException ex) { return Results.BadRequest(new { error = $"Not a valid Aura export file: {ex.Message}" }); }
        if (file == null) return Results.BadRequest(new { error = "The file is empty" });

        try
        {
            var counts = await DataTransfer.ImportAsync(db, file, replace);
            return Results.Ok(new { ok = true, imported = counts });
        }
        catch (InvalidOperationException ex) { return Results.Conflict(new { error = ex.Message }); }
        catch (Exception ex) when (ex is InvalidDataException or Microsoft.EntityFrameworkCore.DbUpdateException)
        {
            return Results.BadRequest(new { error = $"Import failed and nothing was changed: {ex.InnerException?.Message ?? ex.Message}" });
        }
    }
}

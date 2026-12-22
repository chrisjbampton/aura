using Aura.Api.Data;
using Aura.Api.Services;

namespace Aura.Api.Endpoints;

/// <summary>Serves documents from the allowed roots, read-only.</summary>
public static class PreviewEndpoints
{
    public static void MapPreviewEndpoints(this WebApplication app) => app.MapGet("/api/preview", Preview);

    static async Task<IResult> Preview(AuraDbContext db, HttpResponse response, string? path = null)
    {
        var (file, refusal) = DocumentPreview.Resolve(await DocumentPreview.LoadRootsAsync(db), path);
        if (file == null) return Results.Json(new { error = refusal!.Error }, statusCode: refusal.Status);

        response.Headers.XContentTypeOptions = "nosniff";
        return Results.Stream(File.OpenRead(file.Path), file.ContentType);
    }
}

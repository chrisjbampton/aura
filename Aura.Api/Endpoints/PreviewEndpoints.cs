using Aura.Api.Data;
using Aura.Api.Services;

namespace Aura.Api.Endpoints;

/// <summary>Serves documents from the allowed roots, read-only.</summary>
public static class PreviewEndpoints
{
    public static void MapPreviewEndpoints(this WebApplication app)
    {
        app.MapGet("/api/preview", Preview);
        app.MapGet("/api/preview/html", PreviewHtml);
    }

    static Task<IResult> Preview(AuraDbContext db, HttpResponse response, string? path = null) =>
        Serve(db, response, path, DocumentPreview.Documents);

    static Task<IResult> PreviewHtml(AuraDbContext db, HttpResponse response, string? path = null)
    {
        SandboxedHtml.Protect(response);
        return Serve(db, response, path, DocumentPreview.Html);
    }

    static async Task<IResult> Serve(AuraDbContext db, HttpResponse response, string? path, PreviewKind kind)
    {
        var (file, refusal) = DocumentPreview.Resolve(await DocumentPreview.LoadRootsAsync(db), path, kind);
        if (file == null) return Results.Json(new { error = refusal!.Error }, statusCode: refusal.Status);

        response.Headers.XContentTypeOptions = "nosniff";
        return Results.Stream(File.OpenRead(file.Path), file.ContentType);
    }
}

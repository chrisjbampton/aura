using Aura.Api.Data;
using Aura.Api.Services;

namespace Aura.Api.Endpoints;

/// <summary>Serves documents from the allowed roots, read-only.</summary>
public static class PreviewEndpoints
{
    /// <summary>
    /// What an HTML report may do. It was written by an agent, so 'sandbox' without allow-same-origin gives it an origin
    /// of its own, even when opened straight in a tab, and it may load and contact nothing: everything is inline.
    /// </summary>
    const string HtmlPolicy =
        "sandbox allow-scripts allow-popups allow-downloads; default-src 'none'; script-src 'unsafe-inline'; " +
        "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; " +
        "frame-src 'none'; form-action 'none'; base-uri 'none'";

    public static void MapPreviewEndpoints(this WebApplication app)
    {
        app.MapGet("/api/preview", Preview);
        app.MapGet("/api/preview/html", PreviewHtml);
    }

    static Task<IResult> Preview(AuraDbContext db, HttpResponse response, string? path = null) =>
        Serve(db, response, path, DocumentPreview.Documents);

    static Task<IResult> PreviewHtml(AuraDbContext db, HttpResponse response, string? path = null)
    {
        response.Headers.ContentSecurityPolicy = HtmlPolicy;
        response.Headers["Referrer-Policy"] = "no-referrer";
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

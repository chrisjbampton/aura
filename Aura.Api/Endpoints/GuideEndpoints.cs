// Responsibility: the HTTP API for the built-in guides: list them, and get one as Markdown.
using Aura.Api.Services;

namespace Aura.Api.Endpoints;

public static class GuideEndpoints
{
    public static void MapGuideEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/guides");
        g.MapGet("", (GuideLibrary guides) => Results.Ok(guides.List()));
        g.MapGet("/{slug}", (GuideLibrary guides, string slug) =>
            guides.Get(slug) is { } guide ? Results.Ok(guide) : Results.NotFound(new { error = $"No guide '{slug}'" }));
    }
}

// Responsibility: the MCP tools that read the guides built into Aura (how-tos and references for the Aura team).
using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol.Server;
using static Aura.Mcp.Tools.ApiClient;

namespace Aura.Mcp.Tools;

[McpServerToolType]
public static class GuideTools
{
    [McpServerTool(Name = "list_guides"), Description("The guides built into Aura: slug, title and a one-line summary each. They cover the Aura team: how to build an agent team for a project, the project profile (.aura/project.json) reference, and the process the team follows. Read one with get_guide.")]
    public static Task<JsonElement> ListGuides(HttpClient http) => Get(http, "/api/guides");

    [McpServerTool(Name = "get_guide"), Description("One of Aura's built-in guides, as Markdown (see list_guides for the slugs). Use 'building-a-team' when setting up or changing a project's agent team.")]
    public static Task<JsonElement> GetGuide(
        HttpClient http,
        [Description("The guide's slug, e.g. building-a-team, team-profile, team-process.")] string slug)
        => Get(http, $"/api/guides/{Uri.EscapeDataString(slug)}");
}

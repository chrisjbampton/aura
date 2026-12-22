// Responsibility: the MCP tools that report what the work has cost.
using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol.Server;
using static Aura.Mcp.Tools.ApiClient;

namespace Aura.Mcp.Tools;

[McpServerToolType]
public static class UsageTools
{
    [McpServerTool(Name = "get_usage"), Description("Token usage, estimated cost and agent run times for a node and everything under it (closed items included): totals, the orchestrator's own share, each agent, by role and by role+model, and by direct child work item. Built from the Claude Code telemetry sent to Aura; costs are client-side estimates, not billed amounts. All zeros means no telemetry has arrived, or the agent nodes lack agentId and the run node lacks its session ids.")]
    public static Task<JsonElement> GetUsage(
        HttpClient http,
        [Description("Node key (e.g. PLAT-250, N-42) or numeric id.")] string key)
        => Get(http, $"/api/nodes/{Uri.EscapeDataString(key)}/usage");
}

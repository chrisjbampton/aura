// Responsibility: reading the Agent tool's hook JSON.
using System.Text.Json;

namespace Aura.Mcp.Hooks;

/// <summary>The parts Aura needs of the JSON Claude Code gives a PreToolUse or PostToolUse hook on the Agent tool.</summary>
internal sealed record AgentToolCall(
    string Event, BriefMarkers Markers, string AgentType, string? Description, string? AgentId)
{
    public const string PreToolUse = "PreToolUse";
    public const string PostToolUse = "PostToolUse";

    /// <summary>Null for anything that is not an Agent tool call ("Task" is the tool's older name).</summary>
    public static AgentToolCall? Parse(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (Text(root, "tool_name") is not ("Agent" or "Task") || !root.TryGetProperty("tool_input", out var input)) return null;
        if (Text(root, "hook_event_name") is not { } hookEvent) return null;

        // Foreground ("completed") and background ("async_launched") responses both carry agentId.
        var agentId = root.TryGetProperty("tool_response", out var response) ? Text(response, "agentId") : null;
        return new(hookEvent, BriefMarkers.Parse(Text(input, "prompt")),
            Text(input, "subagent_type") ?? "general-purpose", Text(input, "description"), agentId);
    }

    static string? Text(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value)
        && value.ValueKind == JsonValueKind.String && value.GetString() is { Length: > 0 } text ? text : null;
}

namespace Aura.Mcp.Hooks;

/// <summary>A change to make to one node. <see cref="OnlyIfOpen"/>: skip it if the node is closed or already there.</summary>
internal sealed record NodeUpdate(string Key, object Body, bool OnlyIfOpen);

/// <summary>Decides what an Agent tool call means for Aura. Pure: no I/O.</summary>
internal static class NodeUpdatePlanner
{
    public const string Started = "InProgress";

    public static IReadOnlyList<NodeUpdate> Plan(AgentToolCall call)
    {
        var (workItem, agentNode) = call.Markers;
        if (call.Event == AgentToolCall.PreToolUse)
        {
            var note = $"Started {call.AgentType} agent" + (call.Description is null ? "" : $": {call.Description}");
            return new[] { workItem, agentNode }.OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase)
                .Select(key => new NodeUpdate(key, new { status = Started, note, silent = true }, OnlyIfOpen: true))
                .ToList();
        }
        if (call.Event == AgentToolCall.PostToolUse && agentNode != null && call.AgentId != null)
            return [new(agentNode, new { properties = new { agentId = call.AgentId }, silent = true }, OnlyIfOpen: false)];
        return [];
    }

    /// <summary>Whether a node in this status may be marked started: never reopen closed work or repeat a start.</summary>
    public static bool CanStart(string? status, IReadOnlySet<string> closedStatuses) =>
        status is null || (!status.Equals(Started, StringComparison.OrdinalIgnoreCase) && !closedStatuses.Contains(status));
}

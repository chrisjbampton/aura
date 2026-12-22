// Responsibility: deciding what an Agent tool call changes in Aura.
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

    /// <summary>
    /// Whether a node may be marked started: never reopen closed work or repeat a start, take a proposal out of
    /// triage, or take what is waiting on the person (tagged "user") off their list.
    /// </summary>
    public static bool CanStart(string? status, string? tags, IReadOnlySet<string> closedStatuses)
    {
        if (status is null) return true;
        if (Is(Started) || Is("Proposed") || closedStatuses.Contains(status)) return false;
        return !((Is("Waiting") || Is("Escalated")) && IsForPerson(tags));

        bool Is(string other) => status.Equals(other, StringComparison.OrdinalIgnoreCase);
    }

    static bool IsForPerson(string? tags) =>
        (tags ?? "").Split(',', StringSplitOptions.TrimEntries).Contains("user", StringComparer.OrdinalIgnoreCase);
}

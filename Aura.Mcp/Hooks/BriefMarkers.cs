// Responsibility: finding the marker lines in an agent's brief.
using System.Text.RegularExpressions;

namespace Aura.Mcp.Hooks;

/// <summary>
/// The marker lines an orchestrator puts in an agent's brief: "Aura work item: KEY" and "Aura agent node: KEY".
/// A marker must be the whole line (a list bullet, bold or backticks around it are allowed), so prose that merely
/// mentions one is ignored. The first of each kind wins.
/// </summary>
internal sealed partial record BriefMarkers(string? WorkItem, string? AgentNode)
{
    public static BriefMarkers Parse(string? prompt)
    {
        string? workItem = null, agentNode = null;
        foreach (Match match in MarkerLine().Matches(prompt ?? ""))
        {
            var key = match.Groups["key"].Value;
            if (match.Groups["kind"].Value.StartsWith("work", StringComparison.OrdinalIgnoreCase)) workItem ??= key;
            else agentNode ??= key;
        }
        return new(workItem, agentNode);
    }

    // The key excludes what Aura rejects in keys, the decoration around it, and <> so a "<KEY>" placeholder never matches.
    [GeneratedRegex(@"^[ \t]*(?:[-*+>][ \t]+)?[*_`]*Aura (?<kind>work item|agent node)[*_`]*:[*_`]*[ \t]+[*_`]*(?<key>[^\s/\\?#<>*`]{1,100}?)[*_`]*\.?[ \t\r]*$",
        RegexOptions.Multiline | RegexOptions.IgnoreCase)]
    private static partial Regex MarkerLine();
}

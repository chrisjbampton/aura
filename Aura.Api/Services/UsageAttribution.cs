// Responsibility: decides which node each recorded API request belongs to, from the ids nodes hold in their properties.
using System.Text.Json;
using Aura.Api.Models;

namespace Aura.Api.Services;

/// <summary>A node that claims requests: an agent by its agentId, or whoever ran a session by its session ids.</summary>
public sealed record UsageClaimant(int NodeId, bool IsAgent, string? AgentId, IReadOnlyList<string> SessionIds, DateTime Since);

public enum UsageShare
{
    /// <summary>Made by the agent, or in the session, that the node records.</summary>
    Own,
    /// <summary>Made by a subagent that has no node, in a session the node records.</summary>
    UnrecordedAgent
}

public sealed record UsageOwner(int NodeId, UsageShare Share);

/// <summary>
/// A request with an agent id belongs to the agent node with that agentId; one without belongs to the node that records
/// its session (sessionId, sessionIds or orchestratorSession). Where several nodes claim the same id (an agent sent on to
/// a second item, a session that ran two scopes), the one that began most recently before the request has it.
/// </summary>
public sealed class UsageAttribution
{
    readonly Dictionary<string, List<UsageClaimant>> _byAgent;
    readonly Dictionary<string, List<UsageClaimant>> _bySession;

    public UsageAttribution(IReadOnlyCollection<UsageClaimant> claimants)
    {
        _byAgent = claimants.Where(c => c is { IsAgent: true, AgentId: not null })
            .GroupBy(c => c.AgentId!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => InOrder(g), StringComparer.OrdinalIgnoreCase);
        _bySession = claimants.SelectMany(c => c.SessionIds.Select(session => (session, c)))
            .GroupBy(x => x.session, x => x.c, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => InOrder(g), StringComparer.OrdinalIgnoreCase);
    }

    static List<UsageClaimant> InOrder(IEnumerable<UsageClaimant> claimants) =>
        claimants.OrderBy(c => c.Since).ThenBy(c => c.NodeId).ToList();

    public IReadOnlyCollection<string> AgentIds => _byAgent.Keys;
    public IReadOnlyCollection<string> SessionIds => _bySession.Keys;

    /// <summary>Null when no node claims the request: it is unattributed.</summary>
    public UsageOwner? OwnerOf(ApiRequest request)
    {
        if (request.AgentId != null && _byAgent.TryGetValue(request.AgentId, out var agents))
            return new(At(agents, request.At), UsageShare.Own);
        if (!_bySession.TryGetValue(request.SessionId, out var sessions)) return null;
        return new(At(sessions, request.At), request.AgentId == null ? UsageShare.Own : UsageShare.UnrecordedAgent);
    }

    static int At(List<UsageClaimant> inOrder, DateTime at) => (inOrder.LastOrDefault(c => c.Since <= at) ?? inOrder[0]).NodeId;

    /// <summary>The claim a node makes through its properties, or null if it records no id.</summary>
    public static UsageClaimant? Claim(int nodeId, bool isAgent, JsonElement? properties, DateTime createdAt)
    {
        var agentId = isAgent ? NodeProperty.Text(properties, "agentId") : null;
        List<string> sessions = [.. new[] { NodeProperty.Text(properties, "sessionId"), NodeProperty.Text(properties, "orchestratorSession") }
            .Concat(NodeProperty.Texts(properties, "sessionIds"))
            .OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase)];
        if (agentId == null && sessions.Count == 0) return null;
        var since = NodeProperty.Time(properties, "startedAt") ?? NodeProperty.Time(properties, "scopeSince") ?? createdAt;
        return new(nodeId, isAgent, agentId, sessions, since);
    }
}

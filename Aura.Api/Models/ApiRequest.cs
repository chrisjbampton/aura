// Responsibility: the stored form of one model API request reported by telemetry.
namespace Aura.Api.Models;

/// <summary>
/// One model API request reported by an agent harness's telemetry (Claude Code's claude_code.api_request event).
/// Deliberately not linked to a node: who it belongs to is worked out when usage is asked for, so that a request
/// arriving before its agent node records its ids is still counted.
/// </summary>
public class ApiRequest
{
    public int Id { get; set; }

    public DateTime At { get; set; }
    public string SessionId { get; set; } = string.Empty;

    /// <summary>The subagent that made the request; null for the main session.</summary>
    public string? AgentId { get; set; }
    public string? ParentAgentId { get; set; }

    public string? Model { get; set; }

    /// <summary>The harness's own estimate, not a bill.</summary>
    public double CostUsd { get; set; }
    public long InputTokens { get; set; }
    public long OutputTokens { get; set; }
    public long CacheReadTokens { get; set; }
    public long CacheCreationTokens { get; set; }
    public long DurationMs { get; set; }

    /// <summary>What identifies the request, so that an exporter's retry is not counted twice.</summary>
    public string? DedupKey { get; set; }

    /// <summary>The attributes kept for audit, as a JSON object. Nothing that identifies the user or account.</summary>
    public string? Attributes { get; set; }
}

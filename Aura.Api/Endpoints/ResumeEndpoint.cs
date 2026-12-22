using System.Net;
using System.Text.Json;
using Aura.Api.Data;
using Aura.Api.Services;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>Resumes the orchestrator of an agentic workstream, or just says how (dryRun).</summary>
public static class ResumeEndpoint
{
    const string ScopeType = "agentic-workstream";

    // A body is required: a JSON content type cannot be sent cross-origin without a CORS preflight.
    public record ResumeRequest(bool DryRun = false);

    public static async Task<IResult> Resume(AuraDbContext db, HttpContext http, string keyOrId, ResumeRequest req)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        if (!string.Equals(node.Type, ScopeType, StringComparison.OrdinalIgnoreCase))
            return Results.BadRequest(new { error = $"Only a node of type {ScopeType} can be resumed" });

        var properties = ParseProperties(node.Properties);
        string? Text(string name) =>
            properties is { } p && p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : null;
        var session = Text("orchestratorSession");
        var repo = Text("repo");

        var problems = ResumeCommand.Check(node.Key, session, repo);
        var command = problems.Count == 0
            ? ResumeCommand.Build(await ResumeCommand.TemplateAsync(db), node.Key, session!, repo!)
            : null;
        var local = http.Connection.RemoteIpAddress is { } address && IPAddress.IsLoopback(address);

        if (!req.DryRun)
        {
            if (command == null) return Results.BadRequest(new { error = string.Join("; ", problems.Select(p => p.Message)) });
            if (!local) return Results.BadRequest(new { error = "A terminal can only be opened from the machine running Aura" });
            if (TerminalLauncher.Launch(command) is { } error) return Results.Problem(error);
        }

        return Results.Ok(new
        {
            node.Key,
            command,
            shell = ResumeCommand.PowerShell ? "powershell" : "sh",
            repo,
            workItem = $"/aura:workitem {node.Key}",
            problems,
            canLaunch = command != null && local && TerminalLauncher.Supported,
            launched = !req.DryRun
        });
    }
}

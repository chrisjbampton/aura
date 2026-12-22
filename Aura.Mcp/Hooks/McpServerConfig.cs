// Responsibility: reading how the plugin's .mcp.json starts the MCP server.
using System.Text.Json;

namespace Aura.Mcp.Hooks;

/// <summary>
/// The args and env the plugin's .mcp.json starts the Aura MCP server with, so the hook talks to the same Aura.
/// </summary>
internal sealed record McpServerConfig(string[] Args, IReadOnlyDictionary<string, string> Env)
{
    public static readonly McpServerConfig None = new([], new Dictionary<string, string>());

    public static McpServerConfig Load(string? pluginRoot)
    {
        if (pluginRoot == null) return None;
        var path = Path.Combine(pluginRoot, ".mcp.json");
        if (!File.Exists(path)) return None;
        using var doc = JsonDocument.Parse(File.ReadAllText(path));
        if (!doc.RootElement.TryGetProperty("mcpServers", out var servers) || !servers.TryGetProperty("aura", out var aura))
            return None;

        var args = aura.TryGetProperty("args", out var a) && a.ValueKind == JsonValueKind.Array
            ? a.EnumerateArray().Select(v => v.GetString() ?? "").ToArray()
            : [];
        // Values left for Claude Code to expand ("${VAR}") are skipped: the hook inherits the real environment.
        var env = aura.TryGetProperty("env", out var e) && e.ValueKind == JsonValueKind.Object
            ? e.EnumerateObject()
                .Where(p => p.Value.ValueKind == JsonValueKind.String && !p.Value.GetString()!.Contains("${"))
                .ToDictionary(p => p.Name, p => p.Value.GetString()!)
            : new Dictionary<string, string>();
        return new(args, env);
    }
}

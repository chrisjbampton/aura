// Responsibility: running `aura-mcp hook` without ever failing the tool call.
using System.Text;
using System.Text.Json;

namespace Aura.Mcp.Hooks;

/// <summary>
/// `aura-mcp hook`: what the plugin's Claude Code hooks run. Reads the hook JSON on stdin and records the agent in
/// Aura. It must never block or fail the tool call: it prints nothing, always exits 0, and only logs to a temp file.
/// </summary>
internal static class HookCommand
{
    static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(2);
    static readonly TimeSpan TotalTimeout = TimeSpan.FromSeconds(5);

    public static async Task<int> RunAsync(string[] args)
    {
        try
        {
            using var deadline = new CancellationTokenSource(TotalTimeout);
            // Read stdin as UTF-8 whatever the console code page is.
            using var input = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
            var call = AgentToolCall.Parse(await input.ReadToEndAsync(deadline.Token));
            if (call == null) return 0;
            var updates = NodeUpdatePlanner.Plan(call);
            if (updates.Count == 0) return 0;

            var server = McpServerConfig.Load(Environment.GetEnvironmentVariable("CLAUDE_PLUGIN_ROOT"));
            foreach (var (name, value) in server.Env) Environment.SetEnvironmentVariable(name, value);
            var (url, _) = ApiUrl.Resolve([.. args, .. server.Args], AppSettingsUrl());

            using var http = new HttpClient { BaseAddress = url, Timeout = RequestTimeout };
            await new AgentHook(http, Log).ApplyAsync(updates, deadline.Token);
        }
        catch (Exception ex)
        {
            Log(ex.Message);
        }
        return 0;
    }

    static string? AppSettingsUrl()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "appsettings.json");
        if (!File.Exists(path)) return null;
        using var doc = JsonDocument.Parse(File.ReadAllText(path));
        return doc.RootElement.TryGetProperty("AuraApi", out var api) && api.TryGetProperty("BaseUrl", out var url)
            ? url.GetString()
            : null;
    }

    static void Log(string message)
    {
        try
        {
            var path = Path.Combine(Path.GetTempPath(), "aura-hook.log");
            // Start again rather than grow for ever.
            if (new FileInfo(path) is { Exists: true, Length: > 1_000_000 }) File.Delete(path);
            File.AppendAllText(path, $"{DateTime.UtcNow:O} {message}{Environment.NewLine}");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
        }
    }
}

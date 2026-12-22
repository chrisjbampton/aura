// Responsibility: applying planned node updates through the Aura API.
using System.Net.Http.Json;
using System.Text.Json;

namespace Aura.Mcp.Hooks;

/// <summary>Applies planned node updates through the Aura API. A node that fails does not stop the others;
/// an unreachable server does.</summary>
internal sealed class AgentHook(HttpClient http, Action<string> log)
{
    public async Task ApplyAsync(IReadOnlyList<NodeUpdate> updates, CancellationToken cancel = default)
    {
        foreach (var update in updates)
        {
            var url = "api/nodes/" + Uri.EscapeDataString(update.Key);
            try
            {
                if (update.OnlyIfOpen && !await IsOpenToStartAsync(url, cancel)) continue;
                using var response = await http.PutAsJsonAsync(url, update.Body, cancel);
                if (!response.IsSuccessStatusCode) log($"PUT {update.Key}: {(int)response.StatusCode}");
            }
            catch (Exception ex)
            {
                log($"{update.Key}: {ex.Message}");
                // No answer at all: don't make the tool call wait out the timeout again for the next node.
                if (ex is OperationCanceledException or HttpRequestException { StatusCode: null }) return;
            }
        }
    }

    // Anything that cannot be read (missing node, no vocabulary) throws, so nothing is written on a guess.
    async Task<bool> IsOpenToStartAsync(string url, CancellationToken cancel)
    {
        var node = await http.GetFromJsonAsync<JsonElement>(url + "?eventLimit=0", cancel);
        var detail = node.GetProperty("node");
        var status = detail.GetProperty("status").GetString();
        var tags = detail.TryGetProperty("tags", out var t) ? t.GetString() : null;
        var vocabulary = await http.GetFromJsonAsync<JsonElement>("api/vocab?kind=status", cancel);
        var closed = vocabulary.GetProperty("statuses").EnumerateArray()
            .Where(s => s.GetProperty("closed").GetBoolean())
            .Select(s => s.GetProperty("value").GetString()!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        return NodeUpdatePlanner.CanStart(status, tags, closed);
    }
}

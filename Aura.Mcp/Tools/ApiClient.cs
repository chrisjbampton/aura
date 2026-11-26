using System.Net.Http.Json;
using System.Text.Json;

namespace Aura.Mcp.Tools;

/// <summary>Thin HTTP helpers shared by the tools. Errors from the API come back as {error}, so they are returned as-is.</summary>
internal static class ApiClient
{
    public static Task<JsonElement> Get(HttpClient http, string url) => Send(http, () => http.GetAsync(url));
    public static Task<JsonElement> Post(HttpClient http, string url, object body) => Send(http, () => http.PostAsJsonAsync(url, body));
    public static Task<JsonElement> Put(HttpClient http, string url, object body) => Send(http, () => http.PutAsJsonAsync(url, body));
    public static Task<JsonElement> Delete(HttpClient http, string url) => Send(http, () => http.DeleteAsync(url));

    static async Task<JsonElement> Send(HttpClient http, Func<Task<HttpResponseMessage>> call)
    {
        try
        {
            var response = await call();
            var text = await response.Content.ReadAsStringAsync();
            if (string.IsNullOrWhiteSpace(text))
                return Error($"Aura API returned {(int)response.StatusCode} {response.ReasonPhrase} with no body");
            return JsonSerializer.Deserialize<JsonElement>(text);
        }
        catch (HttpRequestException ex)
        {
            return Error($"Aura server is unreachable at {http.BaseAddress} — start the Aura server (or fix the URL: --url, AURA_API_BASE_URL or ~/.aura/config.json) and retry. Detail: {ex.Message}");
        }
        catch (TaskCanceledException)
        {
            return Error($"Aura server at {http.BaseAddress} did not respond in time");
        }
        catch (JsonException ex)
        {
            return Error($"Aura API returned something that is not JSON: {ex.Message}");
        }
    }

    public static JsonElement Error(string message) =>
        JsonSerializer.SerializeToElement(new { error = message });

    public static string Query(params (string Key, string? Value)[] pairs)
    {
        var parts = pairs.Where(p => p.Value != null).Select(p => $"{p.Key}={Uri.EscapeDataString(p.Value!)}");
        var qs = string.Join("&", parts);
        return qs.Length > 0 ? "?" + qs : "";
    }

    public static string? Flag(bool? value) => value == true ? "true" : null;

    /// <summary>Parses an agent-supplied JSON object string. Null in, null out; invalid JSON is reported, not thrown.</summary>
    public static bool TryParseObject(string? json, out JsonElement? element, out JsonElement error)
    {
        element = null;
        error = default;
        if (string.IsNullOrWhiteSpace(json)) return true;
        try
        {
            var parsed = JsonSerializer.Deserialize<JsonElement>(json);
            if (parsed.ValueKind != JsonValueKind.Object)
            {
                error = Error("properties must be a JSON object, e.g. {\"nextStep\":\"…\"}");
                return false;
            }
            element = parsed;
            return true;
        }
        catch (JsonException ex)
        {
            error = Error($"properties is not valid JSON: {ex.Message}");
            return false;
        }
    }
}

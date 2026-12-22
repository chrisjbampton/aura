// Responsibility: reads an OTLP http/json logs body and turns its claude_code.api_request records into ApiRequests.
using System.Globalization;
using System.Text.Json;
using Aura.Api.Models;

namespace Aura.Api.Services;

/// <summary>What a logs body held: the requests to keep, and how many records could not be read.</summary>
public sealed record ParsedLogs(List<ApiRequest> Requests, int Malformed);

public static class OtlpLogParser
{
    const string EventName = "claude_code.api_request";
    const string ShortEventName = "api_request";
    const int MaxAttributesJson = 16_000;

    /// <summary>
    /// The only attributes kept for audit. An allowlist, so that who made the request (user.*, organization.id, and
    /// whatever identifier an exporter adds next) is never stored.
    /// </summary>
    static readonly HashSet<string> Kept = new(StringComparer.Ordinal)
    {
        "event.name", "event.timestamp", "event.sequence", "session.id", "prompt.id", "request_id", "client_request_id",
        "agent_id", "parent_agent_id", "agent.name", "skill.name", "query_source", "request_status",
        "model", "canonical_model", "effort", "speed", "cost_usd", "cost_usd_micros", "duration_ms", "ttft_ms",
        "input_tokens", "output_tokens", "cache_read_tokens", "cache_creation_tokens", "cache_creation_5m_tokens",
        "cache_creation_1h_tokens", "terminal.type", "app.version"
    };

    /// <summary>
    /// resourceLogs → scopeLogs → logRecords. Anything that is not an api_request is ignored; one bad record is
    /// counted and skipped, never failing the rest. Missing or oddly shaped levels are simply empty.
    /// </summary>
    public static ParsedLogs Parse(JsonElement body, DateTime receivedAt)
    {
        var requests = new List<ApiRequest>();
        var malformed = 0;
        foreach (var resource in Items(body, "resourceLogs"))
        foreach (var scope in Items(resource, "scopeLogs"))
        foreach (var record in Items(scope, "logRecords"))
        {
            try
            {
                var attributes = Attributes(record);
                if (!IsApiRequest(record, attributes)) continue;
                if (Read(record, attributes, receivedAt) is { } request) requests.Add(request);
                else malformed++;
            }
            catch (Exception ex) when (ex is InvalidOperationException or FormatException or OverflowException or ArgumentException)
            {
                malformed++;
            }
        }
        return new(requests, malformed);
    }

    static IEnumerable<JsonElement> Items(JsonElement parent, string name) =>
        parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray()
            : [];

    static Dictionary<string, object> Attributes(JsonElement record)
    {
        var result = new Dictionary<string, object>(StringComparer.Ordinal);
        foreach (var attribute in Items(record, "attributes"))
        {
            if (attribute.ValueKind == JsonValueKind.Object && Text(attribute, "key") is { } key &&
                attribute.TryGetProperty("value", out var value) && Value(value) is { } read)
                result[key] = read;
        }
        return result;
    }

    /// <summary>An OTLP AnyValue. 64-bit integers are strings in the standard JSON encoding, numbers from some senders.</summary>
    static object? Value(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Object) return null;
        if (Text(value, "stringValue") is { } text) return text;
        if (value.TryGetProperty("intValue", out var i))
            return i.ValueKind == JsonValueKind.Number ? i.GetInt64()
                : i.ValueKind == JsonValueKind.String && long.TryParse(i.GetString(), CultureInfo.InvariantCulture, out var l) ? l : null;
        if (value.TryGetProperty("doubleValue", out var d))
            return d.ValueKind == JsonValueKind.Number ? d.GetDouble() : null;
        if (value.TryGetProperty("boolValue", out var b) && b.ValueKind is JsonValueKind.True or JsonValueKind.False)
            return b.GetBoolean();
        return null;
    }

    static string? Text(JsonElement parent, string name) =>
        parent.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    static bool IsApiRequest(JsonElement record, Dictionary<string, object> attributes)
    {
        var body = record.TryGetProperty("body", out var b) && b.ValueKind == JsonValueKind.Object ? Text(b, "stringValue") : null;
        var name = attributes.GetValueOrDefault("event.name") as string;
        return body == EventName || Text(record, "eventName") == EventName || name is ShortEventName or EventName;
    }

    /// <summary>Null when the record has neither a cost nor any tokens: there is nothing to count.</summary>
    static ApiRequest? Read(JsonElement record, Dictionary<string, object> a, DateTime receivedAt)
    {
        var cost = Number(a, "cost_usd") ?? Number(a, "cost_usd_micros") / 1_000_000;
        var input = Count(a, "input_tokens");
        var output = Count(a, "output_tokens");
        if (cost == null && input == null && output == null) return null;

        var at = UnixNanos(record, "timeUnixNano") ?? UnixNanos(record, "observedTimeUnixNano") ?? Timestamp(a) ?? receivedAt;
        var session = Id(a, "session.id") ?? "";
        var request = Id(a, "request_id") ?? Id(a, "client_request_id");
        var sequence = Count(a, "event.sequence");
        var json = JsonSerializer.Serialize(a.Where(x => Kept.Contains(x.Key)).ToDictionary());

        return new ApiRequest
        {
            At = at,
            SessionId = session,
            AgentId = Id(a, "agent_id"),
            ParentAgentId = Id(a, "parent_agent_id"),
            Model = Id(a, "model"),
            CostUsd = Math.Max(0, cost ?? 0),
            InputTokens = input ?? 0,
            OutputTokens = output ?? 0,
            CacheReadTokens = Count(a, "cache_read_tokens") ?? 0,
            CacheCreationTokens = Count(a, "cache_creation_tokens") ?? 0,
            DurationMs = Count(a, "duration_ms") ?? 0,
            DedupKey = request != null ? $"r:{request}"
                : sequence != null && session.Length > 0 ? $"s:{session}:{sequence}:{at.Ticks}"
                : null,
            Attributes = json.Length <= MaxAttributesJson ? json : null
        };
    }

    static string? Id(Dictionary<string, object> a, string name) =>
        a.GetValueOrDefault(name) is string s && s.Trim() is { Length: > 0 and <= 100 } trimmed ? trimmed : null;

    static double? Number(Dictionary<string, object> a, string name)
    {
        double? value = a.GetValueOrDefault(name) switch
        {
            long l => l,
            double d => d,
            string s when double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) => d,
            _ => null
        };
        return value is { } v && double.IsFinite(v) ? v : null;
    }

    /// <summary>A whole, non-negative count; anything absurd is treated as absent rather than wrapping a total.</summary>
    static long? Count(Dictionary<string, object> a, string name) =>
        Number(a, name) is { } n and >= 0 and <= 1_000_000_000_000 ? (long)Math.Round(n) : null;

    static DateTime? UnixNanos(JsonElement record, string name)
    {
        if (!record.TryGetProperty(name, out var v)) return null;
        ulong nanos = 0;
        if (v.ValueKind == JsonValueKind.Number) v.TryGetUInt64(out nanos);
        else if (v.ValueKind == JsonValueKind.String) ulong.TryParse(v.GetString(), CultureInfo.InvariantCulture, out nanos);
        return nanos == 0 ? null : DateTime.UnixEpoch.AddTicks((long)(nanos / 100));
    }

    static DateTime? Timestamp(Dictionary<string, object> a) =>
        a.GetValueOrDefault("event.timestamp") is string s &&
        DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var time)
            ? time : null;
}

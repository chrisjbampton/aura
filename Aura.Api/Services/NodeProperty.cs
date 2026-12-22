// Responsibility: typed reads of single values from a node's free-form properties object.
using System.Globalization;
using System.Text.Json;

namespace Aura.Api.Services;

/// <summary>Missing, blank or wrongly typed values read as absent: properties are free text written by agents.</summary>
public static class NodeProperty
{
    public static string? Text(JsonElement? properties, string name) =>
        properties is { ValueKind: JsonValueKind.Object } p && p.TryGetProperty(name, out var v) ? Text(v) : null;

    public static IEnumerable<string> Texts(JsonElement? properties, string name) =>
        properties is { ValueKind: JsonValueKind.Object } p && p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array
            ? v.EnumerateArray().Select(Text).OfType<string>()
            : [];

    public static DateTime? Time(JsonElement? properties, string name) =>
        DateTime.TryParse(Text(properties, name), CultureInfo.InvariantCulture,
            DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var time) ? time : null;

    static string? Text(JsonElement value) =>
        value.ValueKind == JsonValueKind.String && value.GetString()?.Trim() is { Length: > 0 } text ? text : null;
}

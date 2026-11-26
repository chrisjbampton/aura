using System.Text.Json;

namespace Aura.Mcp;

/// <summary>
/// Where the Aura server is. First match wins: --url argument, AURA_API_BASE_URL environment variable,
/// "apiBaseUrl" in ~/.aura/config.json, AuraApi:BaseUrl in appsettings.json, then http://localhost:5100.
/// </summary>
internal static class ApiUrl
{
    public const string Default = "http://localhost:5100";

    public static string ConfigFilePath() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".aura", "config.json");

    public static (Uri Url, string Source) Resolve(string[] args, string? appSettingsValue)
    {
        var candidates = new (string? Value, string Source)[]
        {
            (FromArgs(args), "--url argument"),
            (Environment.GetEnvironmentVariable("AURA_API_BASE_URL"), "AURA_API_BASE_URL"),
            (FromConfigFile(), ConfigFilePath()),
            (appSettingsValue, "appsettings.json"),
        };
        foreach (var (value, source) in candidates)
        {
            if (string.IsNullOrWhiteSpace(value)) continue;
            if (Uri.TryCreate(value.Trim().TrimEnd('/') + "/", UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https")
                return (uri, source);
            throw new ArgumentException($"Invalid Aura server URL '{value}' from {source}. Use something like {Default}");
        }
        return (new Uri(Default + "/"), "default");
    }

    static string? FromArgs(string[] args)
    {
        for (var i = 0; i < args.Length; i++)
        {
            if (args[i] == "--url" && i + 1 < args.Length) return args[i + 1];
            if (args[i].StartsWith("--url=", StringComparison.Ordinal)) return args[i]["--url=".Length..];
        }
        return null;
    }

    static string? FromConfigFile()
    {
        try
        {
            var path = ConfigFilePath();
            if (!File.Exists(path)) return null;
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            return doc.RootElement.TryGetProperty("apiBaseUrl", out var v) ? v.GetString() : null;
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine($"aura-mcp: ignoring unreadable {ConfigFilePath()}: {ex.Message}");
            return null;
        }
    }
}

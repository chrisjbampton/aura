using Microsoft.Data.Sqlite;

namespace Aura.Api.Data;

/// <summary>Where the SQLite database lives, shared by the API, the design-time factory and the transfer tool.</summary>
public static class AuraDatabase
{
    /// <summary>The per-user default: %LOCALAPPDATA%\Aura\aura.db on Windows, ~/.local/share/Aura/aura.db on macOS/Linux.</summary>
    public static string DefaultPath() => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Aura", "aura.db");

    public static string ResolvePath(string? configuredPath) =>
        Path.GetFullPath(string.IsNullOrWhiteSpace(configuredPath) ? DefaultPath() : configuredPath);

    /// <summary>Builds the connection string for a database file (configured path, or the default), creating its folder.</summary>
    public static string ConnectionString(string? configuredPath)
    {
        var path = ResolvePath(configuredPath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        return new SqliteConnectionStringBuilder { DataSource = path, ForeignKeys = true }.ToString();
    }
}

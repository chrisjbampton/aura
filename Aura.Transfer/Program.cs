using System.Text.Json;
using System.Text.Json.Serialization;
using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;

// Moves an AURA database between machines/providers as one JSON file.
//   export --provider sqlserver --connection "<connection string>" --out aura.json
//   export --provider sqlite [--db <file>] --out aura.json
//   import --in aura.json [--db <file>] [--replace]
// Ids are preserved so edges and events keep pointing at the right nodes.

var json = new JsonSerializerOptions { WriteIndented = true, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

try
{
    if (args.Length == 0 || args[0] is "-h" or "--help") return Usage();
    var opts = ParseOptions(args.Skip(1).ToArray());
    return args[0] switch
    {
        "export" => await ExportAsync(opts),
        "import" => await ImportAsync(opts),
        _ => Usage()
    };
}
catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or IOException or JsonException)
{
    Console.Error.WriteLine($"error: {ex.Message}");
    return 1;
}

int Usage()
{
    Console.Error.WriteLine("""
        Usage:
          Aura.Transfer export --provider sqlserver --connection "<connection string>" --out aura.json
          Aura.Transfer export --provider sqlite [--db <file>] --out aura.json
          Aura.Transfer import --in aura.json [--db <file>] [--replace]

        --db defaults to the API's default SQLite path (%LOCALAPPDATA%\Aura\aura.db, ~/.local/share/Aura/aura.db).
        import refuses to touch a database that already has nodes unless --replace is given.
        """);
    return 1;
}

static Dictionary<string, string?> ParseOptions(string[] a)
{
    var d = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
    for (var i = 0; i < a.Length; i++)
    {
        if (!a[i].StartsWith("--")) throw new ArgumentException($"Unexpected argument '{a[i]}'");
        var name = a[i][2..];
        d[name] = name == "replace" ? "true" : i + 1 < a.Length ? a[++i] : throw new ArgumentException($"--{name} needs a value");
    }
    return d;
}

static string Require(Dictionary<string, string?> o, string name) =>
    o.TryGetValue(name, out var v) && !string.IsNullOrWhiteSpace(v) ? v : throw new ArgumentException($"--{name} is required");

async Task<int> ExportAsync(Dictionary<string, string?> o)
{
    var provider = Require(o, "provider").ToLowerInvariant();
    var outPath = Path.GetFullPath(Require(o, "out"));
    var builder = new DbContextOptionsBuilder<AuraDbContext>();
    switch (provider)
    {
        case "sqlserver": builder.UseSqlServer(Require(o, "connection")); break;
        case "sqlite":
            var dbPath = o.GetValueOrDefault("db") is { Length: > 0 } p ? p : AuraDatabase.DefaultPath();
            if (!File.Exists(dbPath)) throw new ArgumentException($"SQLite database not found: {dbPath}");
            builder.UseSqlite(AuraDatabase.ConnectionString(dbPath));
            break;
        default: throw new ArgumentException("--provider must be sqlserver or sqlite");
    }

    await using var db = new AuraDbContext(builder.Options);
    var export = await DataTransfer.ExportAsync(db);

    Directory.CreateDirectory(Path.GetDirectoryName(outPath)!);
    await File.WriteAllTextAsync(outPath, JsonSerializer.Serialize(export, json));
    Console.WriteLine($"Exported {export.Nodes.Count} nodes, {export.Edges.Count} edges, {export.Events.Count} events, " +
                      $"{export.Vocabulary.Count} vocabulary entries to {outPath}");
    return 0;
}

async Task<int> ImportAsync(Dictionary<string, string?> o)
{
    var inPath = Require(o, "in");
    if (!File.Exists(inPath)) throw new ArgumentException($"File not found: {inPath}");
    var export = JsonSerializer.Deserialize<ExportFile>(await File.ReadAllTextAsync(inPath), json)
                 ?? throw new JsonException("File is empty");
    var dbPath = o.GetValueOrDefault("db") is { Length: > 0 } p ? p : AuraDatabase.DefaultPath();
    var replace = o.ContainsKey("replace");
    await using var db = new AuraDbContext(new DbContextOptionsBuilder<AuraDbContext>()
        .UseSqlite(AuraDatabase.ConnectionString(dbPath)).Options);
    await db.Database.MigrateAsync();

    ImportCounts got;
    try { got = await DataTransfer.ImportAsync(db, export, replace); }
    catch (InvalidOperationException ex) when (!replace && ex.Message.Contains("already has nodes"))
    {
        throw new InvalidOperationException($"{dbPath} already has nodes. Re-run with --replace to wipe it first.");
    }
    catch (InvalidDataException ex) { Console.Error.WriteLine($"WARNING: {ex.Message}"); return 2; }
    Console.WriteLine($"Imported {got.Nodes} nodes, {got.Edges} edges, {got.Events} events, {got.Vocabulary} vocabulary entries into {dbPath}");
    return 0;
}

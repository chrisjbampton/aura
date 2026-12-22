using Aura.Api.Data;
using Aura.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Services;

public record NodeDto(int Id, string Key, string Type, string Title, string? Status, int? Priority, string? Body, string? Tags,
    string? SourceType, string? SourceId, DateTime? SyncedAt, DateTime? SnoozedUntil, string? Properties,
    DateTime CreatedAt, DateTime UpdatedAt);
public record EdgeDto(int Id, int FromId, int ToId, string Type, int Rank, string? CreatedBy, DateTime CreatedAt);
public record EventDto(int Id, int NodeId, string Kind, string Text, string? Author, DateTime At);
public record VocabDto(int Id, string Kind, string Value, string? AppliesTo, string? Description, bool Closed, int Sort);

/// <summary>
/// The tracked work as one JSON document. Deliberately not included: machine-specific settings (folders), and
/// ApiRequests, which is this machine's usage telemetry rather than tracked work.
/// </summary>
public class ExportFile
{
    public int FormatVersion { get; set; }
    public DateTime ExportedAt { get; set; }
    public List<NodeDto> Nodes { get; set; } = [];
    public List<EdgeDto> Edges { get; set; } = [];
    public List<EventDto> Events { get; set; } = [];
    public List<VocabDto> Vocabulary { get; set; } = [];
}

public record ImportCounts(int Nodes, int Edges, int Events, int Vocabulary);

/// <summary>Export/import shared by the Aura.Transfer CLI and the web UI, so both produce and read the same file.</summary>
public static class DataTransfer
{
    public const int FormatVersion = 1;

    public static async Task<ExportFile> ExportAsync(AuraDbContext db) => new()
    {
        FormatVersion = FormatVersion,
        ExportedAt = DateTime.UtcNow,
        Nodes = await db.Nodes.AsNoTracking().OrderBy(n => n.Id).Select(n => new NodeDto(
            n.Id, n.Key, n.Type, n.Title, n.Status, n.Priority, n.Body, n.Tags, n.SourceType, n.SourceId,
            n.SyncedAt, n.SnoozedUntil, n.Properties, n.CreatedAt, n.UpdatedAt)).ToListAsync(),
        Edges = await db.Edges.AsNoTracking().OrderBy(e => e.Id).Select(e => new EdgeDto(
            e.Id, e.FromId, e.ToId, e.Type, e.Rank, e.CreatedBy, e.CreatedAt)).ToListAsync(),
        Events = await db.Events.AsNoTracking().OrderBy(e => e.Id).Select(e => new EventDto(
            e.Id, e.NodeId, e.Kind, e.Text, e.Author, e.At)).ToListAsync(),
        Vocabulary = await db.Vocabulary.AsNoTracking().OrderBy(v => v.Id).Select(v => new VocabDto(
            v.Id, v.Kind, v.Value, v.AppliesTo, v.Description, v.Closed, v.Sort)).ToListAsync(),
    };

    /// <summary>
    /// Loads <paramref name="export"/> into <paramref name="db"/> in one transaction (a failure leaves the database as it
    /// was). Refuses a database that already has nodes unless <paramref name="replace"/>. Throws InvalidOperationException
    /// for refusals and returns the row counts found afterwards.
    /// </summary>
    public static async Task<ImportCounts> ImportAsync(AuraDbContext db, ExportFile export, bool replace)
    {
        if (export.FormatVersion != FormatVersion)
            throw new InvalidOperationException($"Unsupported export format {export.FormatVersion} (this version reads {FormatVersion})");
        if (!replace && await db.Nodes.AnyAsync())
            throw new InvalidOperationException("The database already has nodes. Import with replace to wipe it first.");

        await using var tx = await db.Database.BeginTransactionAsync();
        if (replace)
        {
            await db.Edges.ExecuteDeleteAsync();
            await db.Events.ExecuteDeleteAsync();
            await db.Nodes.ExecuteDeleteAsync();
        }
        await db.Vocabulary.ExecuteDeleteAsync(); // the file's vocabulary replaces the seeded one

        foreach (var n in export.Nodes)
            db.Nodes.Add(new Node
            {
                Id = n.Id, Key = n.Key, Type = n.Type, Title = n.Title, Status = n.Status, Priority = n.Priority, Body = n.Body,
                Tags = n.Tags, SourceType = n.SourceType, SourceId = n.SourceId, SyncedAt = n.SyncedAt, SnoozedUntil = n.SnoozedUntil,
                Properties = n.Properties, CreatedAt = n.CreatedAt, UpdatedAt = n.UpdatedAt
            });
        await db.SaveChangesAsync();

        foreach (var e in export.Edges)
            db.Edges.Add(new Edge { Id = e.Id, FromId = e.FromId, ToId = e.ToId, Type = e.Type, Rank = e.Rank, CreatedBy = e.CreatedBy, CreatedAt = e.CreatedAt });
        foreach (var e in export.Events)
            db.Events.Add(new NodeEvent { Id = e.Id, NodeId = e.NodeId, Kind = e.Kind, Text = e.Text, Author = e.Author, At = e.At });
        foreach (var v in export.Vocabulary)
            db.Vocabulary.Add(new VocabEntry { Id = v.Id, Kind = v.Kind, Value = v.Value, AppliesTo = v.AppliesTo, Description = v.Description, Closed = v.Closed, Sort = v.Sort });
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        // Verify against the file rather than trusting SaveChanges.
        var got = new ImportCounts(await db.Nodes.CountAsync(), await db.Edges.CountAsync(),
            await db.Events.CountAsync(), await db.Vocabulary.CountAsync());
        var want = new ImportCounts(export.Nodes.Count, export.Edges.Count, export.Events.Count, export.Vocabulary.Count);
        if (got != want) throw new InvalidDataException($"Row counts differ after import. file={want} database={got}");
        return got;
    }
}

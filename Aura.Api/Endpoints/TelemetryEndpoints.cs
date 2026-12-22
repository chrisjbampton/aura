// Responsibility: receives telemetry exported by agent harnesses (OTLP http/json) and stores what Aura keeps of it.
using System.IO.Compression;
using System.Text.Json;
using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Aura.Api.Endpoints;

/// <summary>
/// The OTLP logs receiver. It sits at /v1/logs, where an exporter given Aura's address as its OTLP endpoint posts.
/// Only JSON is read; requiring that content type also keeps other web pages from posting here without a preflight.
/// </summary>
public static class TelemetryEndpoints
{
    /// <summary>Far above a normal export batch (a few KB a record, 512 records at most by default).</summary>
    const int MaxBodyBytes = 8 * 1024 * 1024;

    public static void MapTelemetryEndpoints(this WebApplication app) => app.MapPost("/v1/logs", PostLogs);

    static async Task<IResult> PostLogs(HttpRequest request, AuraDbContext db, ILoggerFactory loggers)
    {
        if (!request.HasJsonContentType())
            return Results.Json(new { error = "Only OTLP http/json is accepted: set OTEL_EXPORTER_OTLP_PROTOCOL=http/json" },
                statusCode: StatusCodes.Status415UnsupportedMediaType);

        var gzip = string.Equals(request.Headers.ContentEncoding, "gzip", StringComparison.OrdinalIgnoreCase);
        byte[]? bytes;
        JsonDocument document;
        try
        {
            await using var unzipped = gzip ? new GZipStream(request.Body, CompressionMode.Decompress) : null;
            bytes = await ReadBoundedAsync((Stream?)unzipped ?? request.Body);
            if (bytes == null)
                return Results.Json(new { error = "The body is too large" }, statusCode: StatusCodes.Status413PayloadTooLarge);
            document = JsonDocument.Parse(bytes);
        }
        catch (Exception ex) when (ex is JsonException or InvalidDataException)
        {
            return Results.BadRequest(new { error = "The body is not valid JSON" });
        }

        using (document)
        {
            var parsed = OtlpLogParser.Parse(document.RootElement, DateTime.UtcNow);
            if (parsed.Malformed > 0)
                loggers.CreateLogger(nameof(TelemetryEndpoints))
                    .LogWarning("Skipped {Count} unreadable api_request log record(s)", parsed.Malformed);
            await StoreAsync(db, parsed);
        }
        return Results.Ok(new { }); // OTLP's success shape: an empty ExportLogsServiceResponse.
    }

    /// <summary>The whole body, or null if it is longer than the limit (whatever Content-Length claimed).</summary>
    static async Task<byte[]?> ReadBoundedAsync(Stream body)
    {
        using var buffer = new MemoryStream();
        var chunk = new byte[64 * 1024];
        int read;
        while ((read = await body.ReadAsync(chunk)) > 0)
        {
            if (buffer.Length + read > MaxBodyBytes) return null;
            buffer.Write(chunk, 0, read);
        }
        return buffer.ToArray();
    }

    /// <summary>Saves what is new: an exporter that retries a batch sends the same requests again.</summary>
    static async Task StoreAsync(AuraDbContext db, ParsedLogs parsed)
    {
        if (parsed.Requests.Count == 0) return;
        var keys = parsed.Requests.Select(r => r.DedupKey).Where(k => k != null).ToList();
        var known = (await db.ApiRequests.Where(r => keys.Contains(r.DedupKey)).Select(r => r.DedupKey!).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        List<ApiRequest> fresh = [.. parsed.Requests.Where(r => r.DedupKey == null || known.Add(r.DedupKey))];
        db.ApiRequests.AddRange(fresh);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (IsDuplicate(ex)) { await StoreEachAsync(db, fresh); }
    }

    /// <summary>
    /// For when another batch stored one of the same requests between the look-up and the save, which undoes the whole
    /// save: each is saved on its own, and those already there are passed over.
    /// </summary>
    static async Task StoreEachAsync(AuraDbContext db, IReadOnlyList<ApiRequest> requests)
    {
        foreach (var request in requests)
        {
            db.ChangeTracker.Clear();
            request.Id = 0;
            db.ApiRequests.Add(request);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException ex) when (IsDuplicate(ex)) { }
        }
    }

    static bool IsDuplicate(DbUpdateException ex) =>
        ex.InnerException is SqliteException { SqliteExtendedErrorCode: 2067 /* SQLITE_CONSTRAINT_UNIQUE */ };
}

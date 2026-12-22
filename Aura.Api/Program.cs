using Aura.Api.Data;
using Aura.Api.Endpoints;
using Aura.Api.Services;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .WriteTo.File(
        Path.Combine(AppContext.BaseDirectory, "logs", "log-.txt"),
        rollingInterval: RollingInterval.Day,
        retainedFileCountLimit: 14)
    .CreateLogger();

try
{
    // Serve the UI from wwwroot (published output); when running from a dev build, find Aura.Web/dist by
    // walking up from the output folder. Path.Combine keeps this working on Windows, macOS and Linux.
    // The web root has to be chosen before the builder exists: changing it afterwards throws on .NET 10.
    string? webRoot = Path.Combine(AppContext.BaseDirectory, "wwwroot");
    if (!Directory.Exists(webRoot))
    {
        webRoot = null;
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            var devDist = Path.Combine(dir.FullName, "Aura.Web", "dist");
            if (Directory.Exists(devDist)) { webRoot = devDist; break; }
        }
    }
    if (webRoot == null)
        Log.Warning("No UI found (looked for wwwroot and Aura.Web/dist) - only the API will be served");

    var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, WebRootPath = webRoot });
    builder.Host.UseWindowsService();
    builder.Host.UseSerilog();

    // Omit nulls from responses — they are noise for agents reading the JSON.
    builder.Services.ConfigureHttpJsonOptions(o =>
        o.SerializerOptions.DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull);
    builder.Services.AddDbContext<AuraDbContext>(options =>
        options.UseSqlite(AuraDatabase.ConnectionString(builder.Configuration["Database:Path"])));
    builder.Services.AddSingleton<GuideLibrary>();
    builder.Services.AddCors(options =>
        options.AddDefaultPolicy(policy =>
            policy.WithOrigins("http://localhost:5173", "http://localhost:4173")
                  .AllowAnyHeader().AllowAnyMethod()));

    var app = builder.Build();
    app.UseDefaultFiles();
    app.UseStaticFiles();
    app.UseCors();

    app.UseExceptionHandler(exceptionHandlerApp =>
    {
        exceptionHandlerApp.Run(async context =>
        {
            var ex = context.Features.Get<IExceptionHandlerPathFeature>()?.Error;
            Log.Error(ex, "Unhandled exception on {Method} {Path}", context.Request.Method, context.Request.Path);
            context.Response.StatusCode = 500;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new
            {
                error = ex?.Message ?? "An error occurred",
                innerError = ex?.InnerException?.Message,
                stackTrace = ex?.StackTrace
            });
        });
    });

    using (var scope = app.Services.CreateScope())
    {
        var db = scope.ServiceProvider.GetRequiredService<AuraDbContext>();
        await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;"); // readers don't block the writer
        await db.Database.MigrateAsync();
        await VocabEndpoints.SeedAsync(db);
    }

    // Also reports the docs folder so agents (the Aura plugin's skills) can find the work-item folders.
    app.MapGet("/api/health", async (AuraDbContext db) =>
    {
        var roots = await Aura.Api.Services.DocsSettings.LoadAsync(db);
        return Results.Ok(new
        {
            ok = true,
            time = DateTime.UtcNow,
            docsFolder = roots.Configured ? roots.WorkItems : null,
            archiveFolder = roots.Configured ? roots.Archive : null
        });
    });
    app.MapNodeEndpoints();
    app.MapEdgeEndpoints();
    app.MapVocabEndpoints();
    app.MapSettingsEndpoints();
    app.MapTransferEndpoints();
    app.MapFileEndpoints();
    app.MapPreviewEndpoints();
    app.MapTelemetryEndpoints();
    app.MapGuideEndpoints();
    app.MapFallbackToFile("index.html");
    await app.RunAsync();
}
catch (Exception ex)
{
    Log.Fatal(ex, "Host terminated unexpectedly");
}
finally
{
    await Log.CloseAndFlushAsync();
}

using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Serilog;

// The plugin's Claude Code hooks: a one-shot command, so nothing of the MCP server is started for it.
if (args is ["hook", .. var hookArgs]) return await Aura.Mcp.Hooks.HookCommand.RunAsync(hookArgs);

Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .WriteTo.File(
        Path.Combine(AppContext.BaseDirectory, "logs", "log-.txt"),
        rollingInterval: RollingInterval.Day,
        retainedFileCountLimit: 14)
    .CreateLogger();

var builder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
{
    Args = args,
    ContentRootPath = AppContext.BaseDirectory,
});

builder.Logging.ClearProviders();
builder.Logging.AddConsole(options =>
{
    options.LogToStandardErrorThreshold = LogLevel.Trace;
});
builder.Logging.AddSerilog(Log.Logger);

var (apiUrl, apiUrlSource) = Aura.Mcp.ApiUrl.Resolve(args, builder.Configuration["AuraApi:BaseUrl"]);
Log.Information("Aura server: {Url} (from {Source})", apiUrl, apiUrlSource);

builder.Services.AddSingleton(new HttpClient { BaseAddress = apiUrl, Timeout = TimeSpan.FromSeconds(30) });

builder.Services
    .AddMcpServer()
    .WithStdioServerTransport()
    .WithToolsFromAssembly();

await builder.Build().RunAsync();
return 0;

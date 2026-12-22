using System.Text.RegularExpressions;
using Aura.Api.Data;

namespace Aura.Api.Services;

/// <summary>Why a resume command cannot be built from what a node holds.</summary>
public sealed record ResumeProblem(string Field, string Message);

/// <summary>
/// The command that resumes a scope's orchestrator. The command is a template from Settings, never from a node: node
/// values (which agents can write) are only ever validated and then inserted as quoted arguments.
/// </summary>
public static partial class ResumeCommand
{
    public const string TemplateKey = "orchestrator.resumeCommand";

    public static bool PowerShell => OperatingSystem.IsWindows();

    public static string DefaultTemplate => PowerShell
        ? "Set-Location {repo}; claude --resume {session} {prompt}"
        : "cd {repo} && claude --resume {session} {prompt}";

    public static async Task<string> TemplateAsync(AuraDbContext db) =>
        (await db.Settings.FindAsync(TemplateKey))?.Value ?? DefaultTemplate;

    [GeneratedRegex(@"\{(repo|session|prompt)\}")]
    private static partial Regex Placeholder();

    /// <summary>A narrower set than node keys allow: nothing a shell or an argument parser could read as syntax.</summary>
    [GeneratedRegex(@"\A[A-Za-z0-9][A-Za-z0-9._:-]{0,99}\z")]
    private static partial Regex SafeKey();

    /// <summary>Returns an error message for a template that could not be filled safely, or null.</summary>
    public static string? ValidateTemplate(string? template)
    {
        if (string.IsNullOrWhiteSpace(template)) return null;
        if (template.Any(char.IsControl)) return "The resume command must be a single line";
        if (!template.Contains("{session}")) return "The resume command must contain {session}";
        if (Regex.IsMatch(template, @"[""'`]\{(repo|session|prompt)\}|\{(repo|session|prompt)\}[""'`]"))
            return "Do not put quotes around {repo}, {session} or {prompt}: the values are quoted for you";
        return null;
    }

    public static string Prompt(string key) => $"Resume orchestrating {key}: read the answers and carry on (/aura:workitem {key}).";

    public static List<ResumeProblem> Check(string key, string? session, string? repo)
    {
        var problems = new List<ResumeProblem>();
        if (!SafeKey().IsMatch(key))
            problems.Add(new("key", "The key has characters that are not allowed in a command (letters, digits, . _ : - only)"));

        if (string.IsNullOrWhiteSpace(session)) problems.Add(new("orchestratorSession", "orchestratorSession is not set"));
        else if (!Guid.TryParseExact(session, "D", out _)) problems.Add(new("orchestratorSession", "orchestratorSession is not a session id"));

        if (string.IsNullOrWhiteSpace(repo)) problems.Add(new("repo", "repo is not set"));
        else if (repo.Any(char.IsControl) || !Path.IsPathFullyQualified(repo) || !Directory.Exists(repo))
            problems.Add(new("repo", "repo is not an existing folder on the machine running Aura (a full path is needed)"));
        return problems;
    }

    /// <summary>Fills the template. Call only with values that passed <see cref="Check"/>.</summary>
    public static string Build(string template, string key, string session, string repo) =>
        // One pass, so that a value containing a placeholder is not expanded again.
        Placeholder().Replace(template, m => Quote(m.Groups[1].Value switch
        {
            "repo" => repo,
            "session" => session,
            _ => Prompt(key),
        }));

    /// <summary>A literal string in the platform's shell. PowerShell also treats the typographic quotes as quotes.</summary>
    static string Quote(string value) => PowerShell
        ? "'" + Regex.Replace(value, "['\u2018\u2019\u201A\u201B]", "$0$0") + "'"
        : "'" + value.Replace("'", "'\\''") + "'";
}

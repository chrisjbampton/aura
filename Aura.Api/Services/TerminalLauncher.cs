using System.Diagnostics;
using System.Text;

namespace Aura.Api.Services;

/// <summary>Runs a command in a new terminal window on the machine running Aura, where someone can carry on in it.</summary>
public static class TerminalLauncher
{
    const string LinuxTerminal = "/usr/bin/x-terminal-emulator";

    /// <summary>False where there is no desktop to open a window on (a service, a headless box).</summary>
    public static bool Supported =>
        OperatingSystem.IsWindows() ? Environment.UserInteractive
        : OperatingSystem.IsMacOS() || (File.Exists(LinuxTerminal) && Environment.GetEnvironmentVariable("DISPLAY") != null);

    /// <summary>Returns null on success, or an error message. Never throws.</summary>
    public static string? Launch(string command)
    {
        if (!Supported) return "A terminal cannot be opened from this server: copy the command instead.";
        try
        {
            if (OperatingSystem.IsWindows()) LaunchWindows(command);
            else if (OperatingSystem.IsMacOS())
                Start("osascript", "-e", "on run argv", "-e", "tell application \"Terminal\" to do script (item 1 of argv)",
                    "-e", "end run", command);
            else Start(LinuxTerminal, "-e", "bash", "-c", command + "; exec bash");
            return null;
        }
        catch (Exception ex)
        {
            return $"Could not open a terminal on this machine: {ex.Message}";
        }
    }

    static void LaunchWindows(string command)
    {
        // Encoded, so that neither Windows Terminal nor the command line can re-read any of it.
        var encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(command));
        try { Start("wt.exe", "powershell.exe", "-NoExit", "-EncodedCommand", encoded); }
        catch (System.ComponentModel.Win32Exception)
        {
            // No Windows Terminal: a plain console window.
            Process.Start(new ProcessStartInfo("powershell.exe", $"-NoExit -EncodedCommand {encoded}") { UseShellExecute = true });
        }
    }

    static void Start(string file, params string[] arguments)
    {
        var info = new ProcessStartInfo(file) { UseShellExecute = false };
        foreach (var argument in arguments) info.ArgumentList.Add(argument);
        Process.Start(info);
    }
}

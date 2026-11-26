using System.Diagnostics;

namespace Aura.Api.Services;

/// <summary>Opens a folder in the platform's file manager.</summary>
public static class FolderOpener
{
    static readonly Lazy<bool> IsWsl = new(() =>
    {
        try { return OperatingSystem.IsLinux() && File.ReadAllText("/proc/version").Contains("microsoft", StringComparison.OrdinalIgnoreCase); }
        catch { return false; }
    });

    /// <summary>Returns null on success, or an error message. Never throws.</summary>
    public static string? Open(string folder)
    {
        try
        {
            var psi = new ProcessStartInfo { UseShellExecute = false, RedirectStandardError = true, RedirectStandardOutput = true };
            if (OperatingSystem.IsWindows()) { psi.FileName = "explorer.exe"; psi.ArgumentList.Add(folder); }
            else if (OperatingSystem.IsMacOS()) { psi.FileName = "open"; psi.ArgumentList.Add(folder); }
            else if (IsWsl.Value) { psi.FileName = "explorer.exe"; psi.ArgumentList.Add(WslToWindows(folder)); }
            else { psi.FileName = "xdg-open"; psi.ArgumentList.Add(folder); }
            Process.Start(psi);
            return null;
        }
        catch (Exception ex)
        {
            return $"Could not open the folder on this machine: {ex.Message}";
        }
    }

    static string WslToWindows(string path)
    {
        try
        {
            var psi = new ProcessStartInfo("wslpath") { RedirectStandardOutput = true, UseShellExecute = false };
            psi.ArgumentList.Add("-w"); psi.ArgumentList.Add(path);
            using var p = Process.Start(psi)!;
            var output = p.StandardOutput.ReadToEnd().Trim();
            p.WaitForExit(2000);
            return output.Length > 0 ? output : path;
        }
        catch { return path; }
    }
}

using Aura.Api.Data;

namespace Aura.Api.Services;

/// <summary>What the person using the web UI is called, as the author of what they write. Set on the Settings page.</summary>
public static class UserName
{
    public const string Key = "user.name";
    public const string Default = "user";

    public static async Task<string> LoadAsync(AuraDbContext db) => (await db.Settings.FindAsync(Key))?.Value ?? Default;
}

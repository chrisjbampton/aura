namespace Aura.Api.Models;

/// <summary>A key/value configuration entry edited from the web UI (e.g. the docs folder). Lives in the database so it travels with it.</summary>
public class Setting
{
    public string Key { get; set; } = string.Empty;
    public string? Value { get; set; }
}

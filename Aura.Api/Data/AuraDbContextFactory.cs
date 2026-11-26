using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Aura.Api.Data;

/// <summary>Design-time only: lets `dotnet ef` create the context without starting the host.</summary>
public class AuraDbContextFactory : IDesignTimeDbContextFactory<AuraDbContext>
{
    public AuraDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<AuraDbContext>()
            .UseSqlite("Data Source=design-time.db")
            .Options;
        return new AuraDbContext(options);
    }
}

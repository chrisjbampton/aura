using Aura.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace Aura.Api.Data;

public class AuraDbContext : DbContext
{
    public DbSet<Node> Nodes => Set<Node>();
    public DbSet<Edge> Edges => Set<Edge>();
    public DbSet<NodeEvent> Events => Set<NodeEvent>();
    public DbSet<VocabEntry> Vocabulary => Set<VocabEntry>();
    public DbSet<Setting> Settings => Set<Setting>();
    public DbSet<ApiRequest> ApiRequests => Set<ApiRequest>();

    public AuraDbContext(DbContextOptions<AuraDbContext> options) : base(options) { }

    // SQLite has no rowversion: Node.RowVersion is a concurrency token that is replaced with a fresh value on every write.
    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampRowVersions();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampRowVersions();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void StampRowVersions()
    {
        foreach (var entry in ChangeTracker.Entries<Node>())
            if (entry.State is EntityState.Added or EntityState.Modified)
                entry.Property(x => x.RowVersion).CurrentValue = Guid.NewGuid().ToByteArray();
    }

    // Providers return DateTime with Kind=Unspecified, which serialises without a Z. Everything here is UTC.
    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        // SQL Server's default collation is case-insensitive, and key lookups and vocabulary matching rely on that.
        builder.Properties<string>().UseCollation("NOCASE");
        builder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        builder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Node>(e =>
        {
            e.ToTable("Nodes");
            e.HasKey(x => x.Id);
            e.Property(x => x.Key).IsRequired().HasMaxLength(100);
            e.Property(x => x.Type).IsRequired().HasMaxLength(50);
            e.Property(x => x.Title).IsRequired().HasMaxLength(500);
            e.Property(x => x.Status).HasMaxLength(50);
            e.Property(x => x.Tags).HasMaxLength(500);
            e.Property(x => x.SourceType).HasMaxLength(50);
            e.Property(x => x.SourceId).HasMaxLength(300);
            e.Property(x => x.RowVersion).IsConcurrencyToken();
            e.HasIndex(x => x.Key).IsUnique();
            e.HasIndex(x => new { x.SourceType, x.SourceId }).IsUnique()
                .HasFilter("\"SourceType\" IS NOT NULL AND \"SourceId\" IS NOT NULL");
            e.HasIndex(x => x.Type);
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.UpdatedAt);
        });

        modelBuilder.Entity<Edge>(e =>
        {
            e.ToTable("Edges", t => t.HasCheckConstraint("CK_Edges_NoSelfLink", "\"FromId\" <> \"ToId\""));
            e.HasKey(x => x.Id);
            e.Property(x => x.Type).IsRequired().HasMaxLength(50);
            e.Property(x => x.CreatedBy).HasMaxLength(100);
            // Only From cascades; deleting a node removes its incoming edges explicitly (kept from the SQL Server
            // schema, which rejects two cascade paths to the same table).
            e.HasOne(x => x.From).WithMany().HasForeignKey(x => x.FromId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.To).WithMany().HasForeignKey(x => x.ToId).OnDelete(DeleteBehavior.NoAction);
            e.HasIndex(x => new { x.FromId, x.ToId, x.Type }).IsUnique();
            e.HasIndex(x => new { x.ToId, x.Type });
        });

        modelBuilder.Entity<NodeEvent>(e =>
        {
            e.ToTable("NodeEvents");
            e.HasKey(x => x.Id);
            e.Property(x => x.Kind).IsRequired().HasMaxLength(30);
            e.Property(x => x.Text).IsRequired().HasMaxLength(4000);
            e.Property(x => x.Author).HasMaxLength(100);
            e.HasOne(x => x.Node).WithMany(n => n.Events).HasForeignKey(x => x.NodeId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.NodeId, x.At });
            e.HasIndex(x => x.At);
        });

        modelBuilder.Entity<Setting>(e =>
        {
            e.ToTable("Settings");
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(100);
            e.Property(x => x.Value).HasMaxLength(2000);
        });

        modelBuilder.Entity<ApiRequest>(e =>
        {
            e.ToTable("ApiRequests");
            e.HasKey(x => x.Id);
            e.Property(x => x.SessionId).IsRequired().HasMaxLength(100);
            e.Property(x => x.AgentId).HasMaxLength(100);
            e.Property(x => x.ParentAgentId).HasMaxLength(100);
            e.Property(x => x.Model).HasMaxLength(100);
            e.Property(x => x.DedupKey).HasMaxLength(300);
            e.HasIndex(x => x.DedupKey).IsUnique();
            e.HasIndex(x => x.AgentId);
            e.HasIndex(x => x.SessionId);
            e.HasIndex(x => x.At);
        });

        modelBuilder.Entity<VocabEntry>(e =>
        {
            e.ToTable("Vocabulary");
            e.HasKey(x => x.Id);
            e.Property(x => x.Kind).IsRequired().HasMaxLength(20);
            e.Property(x => x.Value).IsRequired().HasMaxLength(50);
            e.Property(x => x.AppliesTo).HasMaxLength(50);
            e.Property(x => x.Description).HasMaxLength(500);
            e.HasIndex(x => new { x.Kind, x.Value, x.AppliesTo }).IsUnique().HasFilter(null);
        });
    }

    private class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v, v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
}

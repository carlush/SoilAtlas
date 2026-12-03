using Microsoft.EntityFrameworkCore;
using SoilAtlas.Server.Models;

namespace SoilAtlas.Server.Data;

public sealed class SoilAtlasDbContext(DbContextOptions<SoilAtlasDbContext> options)
    : DbContext(options)
{
    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<PlotEntity> Plots => Set<PlotEntity>();
    public DbSet<SampleEntity> Samples => Set<SampleEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<UserEntity>()
            .HasIndex(u => u.Email)
            .IsUnique();
    }
}

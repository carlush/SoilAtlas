using Microsoft.EntityFrameworkCore;
using SoilAtlas.Server.Models;

namespace SoilAtlas.Server.Data;

public sealed class SoilAtlasDbContext(DbContextOptions<SoilAtlasDbContext> options)
    : DbContext(options)
{
    public DbSet<PlotEntity> Plots => Set<PlotEntity>();
    public DbSet<SampleEntity> Samples => Set<SampleEntity>();
}

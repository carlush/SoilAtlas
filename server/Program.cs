using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using SoilAtlas.Server.Data;
using SoilAtlas.Server.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<SoilAtlasDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=soilatlas.db"));

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

builder.Services.AddHttpClient();

var app = builder.Build();
app.UseCors();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<SoilAtlasDbContext>();
    db.Database.EnsureCreated();
}

app.MapGet("/api/health", () => Results.Ok(new
{
    service = "SoilAtlas.Server",
    status = "ok",
    timestamp = DateTime.UtcNow.ToString("O")
}));

app.MapGet("/api/plots", async (SoilAtlasDbContext db) =>
    Results.Ok(await db.Plots.OrderByDescending(p => p.UpdatedAt).ToListAsync()));

app.MapPost("/api/plots", async (PlotEntity plot, SoilAtlasDbContext db) =>
{
    var existing = await db.Plots.FindAsync(plot.Id);
    if (existing is null)
        db.Plots.Add(plot);
    else
        db.Entry(existing).CurrentValues.SetValues(plot);

    await db.SaveChangesAsync();
    return Results.Ok(plot);
});

app.MapGet("/api/samples", async (string? plotId, SoilAtlasDbContext db) =>
{
    var query = db.Samples.AsQueryable();
    if (!string.IsNullOrWhiteSpace(plotId))
        query = query.Where(s => s.PlotId == plotId);

    var items = await query.OrderBy(s => s.SampleNumber).ToListAsync();
    return Results.Ok(items.Select(SampleDto.FromEntity));
});

app.MapPost("/api/samples", async (SampleDto dto, SoilAtlasDbContext db) =>
{
    var entity = dto.ToEntity();
    var existing = await db.Samples.FindAsync(entity.Id);
    if (existing is null)
        db.Samples.Add(entity);
    else
        db.Entry(existing).CurrentValues.SetValues(entity);

    await db.SaveChangesAsync();
    return Results.Ok(SampleDto.FromEntity(entity));
});

app.MapDelete("/api/samples/{id}", async (string id, SoilAtlasDbContext db) =>
{
    var existing = await db.Samples.FindAsync(id);
    if (existing is null) return Results.NotFound();
    db.Samples.Remove(existing);
    await db.SaveChangesAsync();
    return Results.NoContent();
});

app.MapPost("/api/sync", async (SyncPayload payload, SoilAtlasDbContext db) =>
{
    foreach (var plot in payload.Plots)
    {
        var existingPlot = await db.Plots.FindAsync(plot.Id);
        if (existingPlot is null)
        {
            db.Plots.Add(plot);
        }
        else if (string.CompareOrdinal(plot.UpdatedAt, existingPlot.UpdatedAt) >= 0)
        {
            db.Entry(existingPlot).CurrentValues.SetValues(plot);
        }
    }

    foreach (var sampleDto in payload.Samples)
    {
        var entity = sampleDto.ToEntity();
        var existingSample = await db.Samples.FindAsync(entity.Id);
        if (existingSample is null)
        {
            db.Samples.Add(entity);
        }
        else if (string.CompareOrdinal(entity.UpdatedAt, existingSample.UpdatedAt) >= 0)
        {
            db.Entry(existingSample).CurrentValues.SetValues(entity);
        }
    }

    await db.SaveChangesAsync();

    var allPlots = await db.Plots.OrderByDescending(p => p.UpdatedAt).ToListAsync();
    var allSamples = await db.Samples.OrderBy(s => s.SampleNumber).ToListAsync();

    return Results.Ok(new SyncResponse(
        DateTime.UtcNow.ToString("O"),
        allPlots,
        allSamples.Select(SampleDto.FromEntity).ToList()
    ));
});

app.MapPost("/api/ai/proxy", async (AiProxyRequest request, IHttpClientFactory httpClientFactory) =>
{
    var apiKey = Environment.GetEnvironmentVariable("SOILATLAS_AI_KEY");
    var baseUrl = Environment.GetEnvironmentVariable("SOILATLAS_AI_URL") ?? "https://openrouter.ai/api/v1";
    if (string.IsNullOrWhiteSpace(apiKey))
    {
        return Results.BadRequest(new { error = "SOILATLAS_AI_KEY не задан на сервере." });
    }

    var client = httpClientFactory.CreateClient();
    client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

    var body = JsonSerializer.Serialize(new
    {
        model = request.Model ?? "google/gemini-2.5-flash",
        messages = new[]
        {
            new { role = "user", content = request.Prompt }
        }
    });

    using var response = await client.PostAsync(
        $"{baseUrl.TrimEnd('/')}/chat/completions",
        new StringContent(body, Encoding.UTF8, "application/json")
    );
    var responseBody = await response.Content.ReadAsStringAsync();
    return Results.Content(responseBody, "application/json", statusCode: (int)response.StatusCode);
});

app.Run();

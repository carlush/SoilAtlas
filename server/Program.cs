using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SoilAtlas.Server.Data;
using SoilAtlas.Server.Models;

var builder = WebApplication.CreateBuilder(args);

var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "SoilAtlas.Server";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "SoilAtlas.Client";
var jwtSecret =
    Environment.GetEnvironmentVariable("SOILATLAS_JWT_SECRET") ??
    builder.Configuration["Jwt:SigningKey"] ??
    "SoilAtlas-LocalDev-SecretKey-ChangeInProd-2026!";

var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret));

builder.Services.AddDbContext<SoilAtlasDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=soilatlas.db"));

builder.Services.AddSingleton<IPasswordHasher<UserEntity>, PasswordHasher<UserEntity>>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = signingKey,
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

builder.Services.AddHttpClient();

var app = builder.Build();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<SoilAtlasDbContext>();
    db.Database.EnsureCreated();
}

string IssueJwtToken(UserEntity user)
{
    var creds = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);
    var claims = new[]
    {
        new Claim(ClaimTypes.NameIdentifier, user.Id),
        new Claim(ClaimTypes.Email, user.Email),
        new Claim(ClaimTypes.Name, user.FullName),
        new Claim("level", user.ExperienceLevel),
    };
    var token = new JwtSecurityToken(
        issuer: jwtIssuer,
        audience: jwtAudience,
        claims: claims,
        expires: DateTime.UtcNow.AddDays(30),
        signingCredentials: creds
    );
    return new JwtSecurityTokenHandler().WriteToken(token);
}

static string NormalizeExperienceLevel(string? raw) =>
    raw is "beginner" or "hobbyist" or "pro" ? raw : "hobbyist";

app.MapGet("/api/health", () => Results.Ok(new
{
    service = "SoilAtlas.Server",
    status = "ok",
    timestamp = DateTime.UtcNow.ToString("O")
}));

app.MapPost("/api/auth/register", async (
    RegisterRequest req,
    SoilAtlasDbContext db,
    IPasswordHasher<UserEntity> hasher) =>
{
    var email = req.Email.Trim().ToLowerInvariant();
    if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
        return Results.BadRequest(new { error = "Укажите корректный email." });
    if (string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 6)
        return Results.BadRequest(new { error = "Пароль должен содержать минимум 6 символов." });
    if (string.IsNullOrWhiteSpace(req.FullName))
        return Results.BadRequest(new { error = "Укажите ФИО исследователя." });

    var exists = await db.Users.AnyAsync(u => u.Email == email);
    if (exists)
        return Results.Conflict(new { error = "Пользователь с таким email уже зарегистрирован." });

    var user = new UserEntity
    {
        Id = Guid.NewGuid().ToString("N"),
        Email = email,
        FullName = req.FullName.Trim(),
        Organization = string.IsNullOrWhiteSpace(req.Organization) ? "Полевой участок" : req.Organization.Trim(),
        ExperienceLevel = NormalizeExperienceLevel(req.ExperienceLevel),
        CreatedAt = DateTime.UtcNow.ToString("O"),
    };
    user.PasswordHash = hasher.HashPassword(user, req.Password);

    db.Users.Add(user);
    await db.SaveChangesAsync();

    var token = IssueJwtToken(user);
    return Results.Ok(new AuthResponse(token, UserDto.FromEntity(user)));
});

app.MapPost("/api/auth/login", async (
    LoginRequest req,
    SoilAtlasDbContext db,
    IPasswordHasher<UserEntity> hasher) =>
{
    var email = req.Email.Trim().ToLowerInvariant();
    var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email);
    if (user is null)
        return Results.Unauthorized();

    var check = hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password);
    if (check == PasswordVerificationResult.Failed)
        return Results.Unauthorized();

    var token = IssueJwtToken(user);
    return Results.Ok(new AuthResponse(token, UserDto.FromEntity(user)));
});

app.MapGet("/api/auth/me", async (ClaimsPrincipal principal, SoilAtlasDbContext db) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Unauthorized();

    var user = await db.Users.FindAsync(userId);
    return user is null ? Results.NotFound() : Results.Ok(UserDto.FromEntity(user));
}).RequireAuthorization();

app.MapPut("/api/auth/level", async (
    UpdateLevelRequest req,
    ClaimsPrincipal principal,
    SoilAtlasDbContext db) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Unauthorized();

    var user = await db.Users.FindAsync(userId);
    if (user is null) return Results.NotFound();

    user.ExperienceLevel = NormalizeExperienceLevel(req.ExperienceLevel);
    await db.SaveChangesAsync();
    return Results.Ok(UserDto.FromEntity(user));
}).RequireAuthorization();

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
}).RequireAuthorization();

app.MapGet("/api/samples", async (string? plotId, SoilAtlasDbContext db) =>
{
    var query = db.Samples.AsQueryable();
    if (!string.IsNullOrWhiteSpace(plotId))
        query = query.Where(s => s.PlotId == plotId);

    var items = await query.OrderBy(s => s.SampleNumber).ToListAsync();
    return Results.Ok(items.Select(SampleDto.FromEntity));
});

app.MapPost("/api/samples", async (SampleDto dto, ClaimsPrincipal principal, SoilAtlasDbContext db) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var entity = dto.ToEntity(userId);
    var existing = await db.Samples.FindAsync(entity.Id);
    if (existing is null)
        db.Samples.Add(entity);
    else
        db.Entry(existing).CurrentValues.SetValues(entity);

    await db.SaveChangesAsync();
    return Results.Ok(SampleDto.FromEntity(entity));
}).RequireAuthorization();

app.MapDelete("/api/samples/{id}", async (string id, SoilAtlasDbContext db) =>
{
    var existing = await db.Samples.FindAsync(id);
    if (existing is null) return Results.NotFound();
    db.Samples.Remove(existing);
    await db.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization();

app.MapPost("/api/sync", async (SyncPayload payload, ClaimsPrincipal principal, SoilAtlasDbContext db) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId))
        return Results.Unauthorized();

    foreach (var plot in payload.Plots)
    {
        plot.UserId ??= userId;
        var existingPlot = await db.Plots.FindAsync(plot.Id);
        if (existingPlot is null)
        {
            db.Plots.Add(plot);
        }
        else if (existingPlot.UserId == null || existingPlot.UserId == userId)
        {
            if (string.CompareOrdinal(plot.UpdatedAt, existingPlot.UpdatedAt) >= 0)
            {
                db.Entry(existingPlot).CurrentValues.SetValues(plot);
            }
        }
    }

    foreach (var sampleDto in payload.Samples)
    {
        var entity = sampleDto.ToEntity(userId);
        var existingSample = await db.Samples.FindAsync(entity.Id);
        if (existingSample is null)
        {
            db.Samples.Add(entity);
        }
        else if (existingSample.UserId == null || existingSample.UserId == userId)
        {
            if (string.CompareOrdinal(entity.UpdatedAt, existingSample.UpdatedAt) >= 0)
            {
                db.Entry(existingSample).CurrentValues.SetValues(entity);
            }
        }
    }

    await db.SaveChangesAsync();

    var userPlots = await db.Plots
        .Where(p => p.UserId == userId || p.UserId == null || p.IsDemo)
        .OrderByDescending(p => p.UpdatedAt)
        .ToListAsync();

    var plotIds = userPlots.Select(p => p.Id).ToHashSet();
    var userSamples = await db.Samples
        .Where(s => s.UserId == userId || s.UserId == null || plotIds.Contains(s.PlotId))
        .OrderBy(s => s.SampleNumber)
        .ToListAsync();

    return Results.Ok(new SyncResponse(
        DateTime.UtcNow.ToString("O"),
        userPlots,
        userSamples.Select(SampleDto.FromEntity).ToList()
    ));
}).RequireAuthorization();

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
}).RequireAuthorization();

app.Run();

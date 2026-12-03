using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace SoilAtlas.Server.Models;

public sealed class UserEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Organization { get; set; } = string.Empty;
    public string ExperienceLevel { get; set; } = "hobbyist";
    public string PasswordHash { get; set; } = string.Empty;
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public sealed class PlotEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string LocationLabel { get; set; } = string.Empty;
    public double AreaHa { get; set; }
    public string RegionKey { get; set; } = "tula_cfo";
    public string Description { get; set; } = string.Empty;
    public bool IsDemo { get; set; }
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
    public string UpdatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public sealed class SampleEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string PlotId { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public int SampleNumber { get; set; }
    public string Title { get; set; } = string.Empty;
    public string CollectedAt { get; set; } = DateTime.UtcNow.ToString("O");
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public double? AltitudeM { get; set; }
    public double? GpsAccuracyM { get; set; }
    public double Ph { get; set; }
    public double HumusPct { get; set; }
    public double MoisturePct { get; set; }
    public string MoistureState { get; set; } = "fresh";
    public string Granulometry { get; set; } = "medium_loam";
    public int A1ThicknessCm { get; set; }
    public string Structure { get; set; } = "granular";
    public string Effervescence { get; set; } = "none";
    public int? CarbonatesDepthCm { get; set; }
    public bool HasPodzolDusting { get; set; }
    public bool IsFloodplain { get; set; }
    public bool HasGleying { get; set; }
    public string ReliefPosition { get; set; } = string.Empty;
    public string Vegetation { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string? MunsellCode { get; set; }
    public string? PhotoDataUrl { get; set; }
    public string HorizonsJson { get; set; } = "[]";
    public string UsleJson { get; set; } = "{}";
    public string DiagnosisJson { get; set; } = "{}";
    public string UpdatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public sealed record UserDto(
    string Id,
    string Email,
    string FullName,
    string Organization,
    string ExperienceLevel,
    string CreatedAt
)
{
    public static UserDto FromEntity(UserEntity u) => new(
        u.Id,
        u.Email,
        u.FullName,
        u.Organization,
        u.ExperienceLevel,
        u.CreatedAt
    );
}

public sealed record RegisterRequest(
    string Email,
    string FullName,
    string? Organization,
    string? ExperienceLevel,
    string Password
);

public sealed record LoginRequest(string Email, string Password);

public sealed record UpdateLevelRequest(string ExperienceLevel);

public sealed record AuthResponse(string Token, UserDto User);

public sealed record SampleDto(
    string Id,
    string PlotId,
    string? UserId,
    int SampleNumber,
    string Title,
    string CollectedAt,
    double Latitude,
    double Longitude,
    double? AltitudeM,
    double? GpsAccuracyM,
    double Ph,
    double HumusPct,
    double MoisturePct,
    string MoistureState,
    string Granulometry,
    int A1ThicknessCm,
    string Structure,
    string Effervescence,
    int? CarbonatesDepthCm,
    bool HasPodzolDusting,
    bool IsFloodplain,
    bool HasGleying,
    string ReliefPosition,
    string Vegetation,
    string Notes,
    string? MunsellCode,
    string? PhotoDataUrl,
    JsonElement Horizons,
    JsonElement Usle,
    JsonElement Diagnosis,
    string UpdatedAt,
    string SyncStatus
)
{
    public SampleEntity ToEntity(string? authenticatedUserId = null) => new()
    {
        Id = Id,
        PlotId = PlotId,
        UserId = authenticatedUserId ?? UserId,
        SampleNumber = SampleNumber,
        Title = Title,
        CollectedAt = CollectedAt,
        Latitude = Latitude,
        Longitude = Longitude,
        AltitudeM = AltitudeM,
        GpsAccuracyM = GpsAccuracyM,
        Ph = Ph,
        HumusPct = HumusPct,
        MoisturePct = MoisturePct,
        MoistureState = MoistureState,
        Granulometry = Granulometry,
        A1ThicknessCm = A1ThicknessCm,
        Structure = Structure,
        Effervescence = Effervescence,
        CarbonatesDepthCm = CarbonatesDepthCm,
        HasPodzolDusting = HasPodzolDusting,
        IsFloodplain = IsFloodplain,
        HasGleying = HasGleying,
        ReliefPosition = ReliefPosition,
        Vegetation = Vegetation,
        Notes = Notes,
        MunsellCode = MunsellCode,
        PhotoDataUrl = PhotoDataUrl,
        HorizonsJson = Horizons.GetRawText(),
        UsleJson = Usle.GetRawText(),
        DiagnosisJson = Diagnosis.GetRawText(),
        UpdatedAt = UpdatedAt
    };

    public static SampleDto FromEntity(SampleEntity e) => new(
        e.Id,
        e.PlotId,
        e.UserId,
        e.SampleNumber,
        e.Title,
        e.CollectedAt,
        e.Latitude,
        e.Longitude,
        e.AltitudeM,
        e.GpsAccuracyM,
        e.Ph,
        e.HumusPct,
        e.MoisturePct,
        e.MoistureState,
        e.Granulometry,
        e.A1ThicknessCm,
        e.Structure,
        e.Effervescence,
        e.CarbonatesDepthCm,
        e.HasPodzolDusting,
        e.IsFloodplain,
        e.HasGleying,
        e.ReliefPosition,
        e.Vegetation,
        e.Notes,
        e.MunsellCode,
        e.PhotoDataUrl,
        JsonDocument.Parse(e.HorizonsJson).RootElement.Clone(),
        JsonDocument.Parse(e.UsleJson).RootElement.Clone(),
        JsonDocument.Parse(e.DiagnosisJson).RootElement.Clone(),
        e.UpdatedAt,
        "synced"
    );
}

public sealed record SyncPayload(List<PlotEntity> Plots, List<SampleDto> Samples);

public sealed record SyncResponse(
    string SyncedAt,
    List<PlotEntity> Plots,
    List<SampleDto> Samples
);

public sealed record AiProxyRequest(string Prompt, string? Model);

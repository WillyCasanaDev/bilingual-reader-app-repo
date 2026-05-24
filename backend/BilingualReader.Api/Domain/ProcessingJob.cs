namespace BilingualReader.Api.Domain;

public sealed class ProcessingJob
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BookId { get; set; }
    public ProcessingStage Stage { get; set; } = ProcessingStage.Extracting;
    public ProcessingStatus Status { get; set; } = ProcessingStatus.Queued;
    public int Percent { get; set; }
    public string? Error { get; set; }
    public string? DiagnosticsJson { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public enum ProcessingStatus
{
    Queued = 0,
    Running = 1,
    Succeeded = 2,
    Failed = 3
}

public enum ProcessingStage
{
    Extracting = 0,
    Segmenting = 1,
    Translating = 2,
    Pronouncing = 3,
    Ready = 4
}

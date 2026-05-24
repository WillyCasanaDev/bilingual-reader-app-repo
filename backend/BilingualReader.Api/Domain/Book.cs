namespace BilingualReader.Api.Domain;

public sealed class Book
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string Format { get; set; } = "pdf";
    public BookStatus Status { get; set; } = BookStatus.Uploaded;
    public string FileKey { get; set; } = string.Empty;
    public bool DefaultShowTranslation { get; set; } = true;
    public bool DefaultShowPronunciation { get; set; }
    public int CurrentSentenceIndex { get; set; }
    public decimal PercentComplete { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public enum BookStatus
{
    Uploaded = 0,
    Processing = 1,
    Ready = 2,
    Failed = 3
}

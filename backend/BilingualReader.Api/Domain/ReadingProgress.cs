namespace BilingualReader.Api.Domain;

public sealed class ReadingProgress
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BookId { get; set; }
    public int CurrentPage { get; set; }
    public int SentenceIndex { get; set; }
    public decimal Percent { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

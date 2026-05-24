namespace BilingualReader.Api.Domain;

public sealed class Sentence
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BookId { get; set; }
    public int Order { get; set; }
    public string EnglishText { get; set; } = string.Empty;
    public string? PageHint { get; set; }
}

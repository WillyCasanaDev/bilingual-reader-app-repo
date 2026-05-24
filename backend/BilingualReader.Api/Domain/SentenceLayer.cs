namespace BilingualReader.Api.Domain;

public sealed class SentenceLayer
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SentenceId { get; set; }
    public SentenceLayerType Type { get; set; }
    public string Content { get; set; } = string.Empty;
}

public enum SentenceLayerType
{
    Translation = 0,
    Pronunciation = 1
}

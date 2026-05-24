namespace BilingualReader.Api.Processing;

public interface ITranslationProvider
{
    Task<IReadOnlyList<string>> TranslateAsync(IReadOnlyList<string> englishSentences, CancellationToken cancellationToken);
}

public interface IPronunciationProvider
{
    Task<IReadOnlyList<string>> BuildPronunciationAsync(IReadOnlyList<string> englishSentences, CancellationToken cancellationToken);
}

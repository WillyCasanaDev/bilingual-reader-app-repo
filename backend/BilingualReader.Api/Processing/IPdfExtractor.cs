namespace BilingualReader.Api.Processing;

public interface IPdfExtractor
{
    Task<PdfExtractionResult> ExtractAsync(string physicalPath, CancellationToken cancellationToken);
}

public sealed record PdfExtractionResult(
    string Text,
    string Source,
    decimal Confidence,
    IReadOnlyList<string> Diagnostics);

using System.Text;
using System.Text.RegularExpressions;
using PDFtoImage;
using SkiaSharp;
using Tesseract;
using UglyToad.PdfPig;

namespace BilingualReader.Api.Processing;

public sealed class PdfExtractor(IConfiguration configuration, ILogger<PdfExtractor> logger) : IPdfExtractor
{
    private const decimal OcrDensityThreshold = 0.05m;

    public async Task<PdfExtractionResult> ExtractAsync(string physicalPath, CancellationToken cancellationToken)
    {
        var (fullText, totalWords, pageCount) = ExtractTextLayer(physicalPath);

        var wordDensity = pageCount == 0 ? 0m : (decimal)totalWords / pageCount;

        if (wordDensity >= OcrDensityThreshold || totalWords > 10)
        {
            logger.LogInformation("PDF text extracted via PdfPig: {Pages} pages, {Words} words.", pageCount, totalWords);
            var confidence = Math.Min(1m, wordDensity / 100);
            return new PdfExtractionResult(
                Text: fullText,
                Source: "text",
                Confidence: confidence,
                Diagnostics: [$"pages={pageCount}", $"words={totalWords}"]);
        }

        logger.LogInformation(
            "Low word density ({Density:F1} words/page) — attempting OCR on {Pages} pages.",
            wordDensity, pageCount);

        try
        {
            var ocrText = await Task.Run(
                () => RunOcr(physicalPath, pageCount, cancellationToken),
                cancellationToken);

            if (string.IsNullOrWhiteSpace(ocrText))
            {
                return new PdfExtractionResult(
                    Text: "OCR produced no text. The PDF may contain unreadable images.",
                    Source: "ocr-empty",
                    Confidence: 0m,
                    Diagnostics: [$"pages={pageCount}", "ocr-produced-no-text"]);
            }

            var ocrWords = ocrText.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
            logger.LogInformation("OCR complete: {Words} words from {Pages} pages.", ocrWords, pageCount);

            return new PdfExtractionResult(
                Text: ocrText,
                Source: "ocr",
                Confidence: 0.85m,
                Diagnostics: [$"pages={pageCount}", $"words={ocrWords}", "engine=tesseract"]);
        }
        catch (TesseractException ex)
        {
            logger.LogError(ex,
                "Tesseract OCR failed. Make sure Tesseract is installed and Tesseract:DataPath is set in appsettings.json.");

            return new PdfExtractionResult(
                Text: "OCR failed: Tesseract is not available. " +
                      "Install Tesseract (see README) and set Tesseract:DataPath in appsettings.json.",
                Source: "ocr-failed",
                Confidence: 0m,
                Diagnostics:
                [
                    "tesseract-not-available",
                    ex.Message[..Math.Min(120, ex.Message.Length)]
                ]);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "OCR rendering failed unexpectedly.");
            return new PdfExtractionResult(
                Text: "OCR rendering failed unexpectedly.",
                Source: "ocr-failed",
                Confidence: 0m,
                Diagnostics: [$"error={ex.GetType().Name}"]);
        }
    }

    private static (string text, int words, int pages) ExtractTextLayer(string physicalPath)
    {
        using var document = PdfDocument.Open(physicalPath);
        var pageTexts = new List<string>();
        var totalWords = 0;

        foreach (var page in document.GetPages())
        {
            var words = page.GetWords().Select(w => w.Text).ToList();
            totalWords += words.Count;
            if (words.Count > 0)
                pageTexts.Add(string.Join(" ", words));
        }

        var rawText = string.Join(" ", pageTexts).Trim();
        return (NormalizeText(rawText), totalWords, document.NumberOfPages);
    }

    // PdfPig sometimes extracts "I" as "|" due to font encoding issues, both as a
    // standalone word ("| tell") and at the start of a word ("|t's"). It also preserves
    // PDF line-break hyphens ("differ- ence") that must be rejoined.
    private static readonly Regex StandalonePipePattern =
        new(@"(?<!\S)\|(?!\S)", RegexOptions.Compiled);

    private static readonly Regex WordStartPipePattern =
        new(@"(?<=\s|^)\|(?=[a-zA-Z])", RegexOptions.Compiled);

    private static readonly Regex LineBreakHyphenPattern =
        new(@"([a-zA-Z])- ([a-zA-Z])", RegexOptions.Compiled);

    private static string NormalizeText(string text)
    {
        text = StandalonePipePattern.Replace(text, "I");
        text = WordStartPipePattern.Replace(text, "I");
        text = LineBreakHyphenPattern.Replace(text, "$1$2");
        return text;
    }

    private string RunOcr(string physicalPath, int knownPageCount, CancellationToken cancellationToken)
    {
        var tessDataPath = configuration["Tesseract:DataPath"]
                           ?? @"C:\Program Files\Tesseract-OCR\tessdata";

        using var engine = new TesseractEngine(tessDataPath, "eng", EngineMode.Default);
        engine.SetVariable("user_defined_dpi", "200");

        var sb = new StringBuilder();
        var pdfBytes = File.ReadAllBytes(physicalPath);
        var pageNum = 0;

        using var ms = new MemoryStream(pdfBytes);
        var renderOptions = new RenderOptions(Dpi: 200, Grayscale: true);
#pragma warning disable CA1416 // PDFtoImage is supported on Windows/Linux/macOS — valid for this server app
        foreach (var bitmap in Conversion.ToImages(ms, options: renderOptions))
        {
            cancellationToken.ThrowIfCancellationRequested();
            pageNum++;

            var tmpPath = Path.Combine(Path.GetTempPath(), $"ocr_{Guid.NewGuid():N}.png");
            try
            {
                using (var fs = File.Create(tmpPath))
                {
                    using var encoded = bitmap.Encode(SKEncodedImageFormat.Png, 100);
                    encoded.SaveTo(fs);
                }

                using var pix = Pix.LoadFromFile(tmpPath);
                using var ocrPage = engine.Process(pix);
                var pageText = ocrPage.GetText()?.Trim();
                if (!string.IsNullOrWhiteSpace(pageText))
                    sb.Append(pageText).Append(' ');

                if (pageNum % 20 == 0 || pageNum == knownPageCount)
                    logger.LogInformation("OCR: {Done}/{Total} pages processed.", pageNum, knownPageCount);
            }
            finally
            {
                bitmap.Dispose();
                try { File.Delete(tmpPath); } catch { /* best effort cleanup */ }
            }
        }
#pragma warning restore CA1416

        return sb.ToString().Trim();
    }
}

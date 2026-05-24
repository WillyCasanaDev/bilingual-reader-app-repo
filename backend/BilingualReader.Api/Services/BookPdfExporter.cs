using BilingualReader.Api.Data;
using BilingualReader.Api.Domain;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace BilingualReader.Api.Services;

public sealed class BookPdfExporter(AppDbContext db)
{
    private static readonly string AccentColor = "#C8A882";
    private static readonly string DimColor    = "#888888";
    private static readonly string LineColor   = "#333333";
    private static readonly string BgColor     = "#1A1A1A";

    public async Task<byte[]?> ExportAsync(
        Guid bookId,
        bool includeTranslation,
        bool includePronunciation,
        CancellationToken cancellationToken)
    {
        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == bookId, cancellationToken);
        if (book is null) return null;

        var sentences = await db.Sentences
            .Where(x => x.BookId == bookId)
            .OrderBy(x => x.Order)
            .ToListAsync(cancellationToken);

        if (sentences.Count == 0) return null;

        var sentenceIds = sentences.Select(x => x.Id).ToHashSet();

        var requestedTypes = new List<SentenceLayerType>();
        if (includeTranslation)    requestedTypes.Add(SentenceLayerType.Translation);
        if (includePronunciation)  requestedTypes.Add(SentenceLayerType.Pronunciation);

        var layers = requestedTypes.Count > 0
            ? await db.SentenceLayers
                .Where(x => sentenceIds.Contains(x.SentenceId) && requestedTypes.Contains(x.Type))
                .ToListAsync(cancellationToken)
            : [];

        var translationMap = includeTranslation
            ? layers.Where(l => l.Type == SentenceLayerType.Translation)
                    .ToDictionary(l => l.SentenceId, l => l.Content)
            : [];

        var pronunciationMap = includePronunciation
            ? layers.Where(l => l.Type == SentenceLayerType.Pronunciation)
                    .ToDictionary(l => l.SentenceId, l => l.Content)
            : [];

        QuestPDF.Settings.License = LicenseType.Community;

        var pdfBytes = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginTop(60);
                page.MarginBottom(60);
                page.MarginHorizontal(72);
                page.DefaultTextStyle(t => t
                    .FontFamily("Georgia")
                    .FontSize(11)
                    .FontColor("#DDDDDD"));
                page.PageColor(BgColor);

                page.Header().Element(ComposeHeader(book.Title));
                page.Content().Element(ComposeBody(sentences, translationMap, pronunciationMap));
                page.Footer().Element(ComposeFooter());
            });
        }).GeneratePdf();

        return pdfBytes;
    }

    private static Action<IContainer> ComposeHeader(string title) => header =>
    {
        header.Column(col =>
        {
            col.Item()
               .PaddingBottom(4)
               .Text(title)
               .FontFamily("Georgia")
               .FontSize(20)
               .FontColor(AccentColor)
               .Bold();

            col.Item()
               .Text("Bilingual Edition · EN / ES")
               .FontSize(9)
               .FontColor(DimColor)
               .Italic();

            col.Item()
               .PaddingTop(14)
               .BorderBottom(1)
               .BorderColor(LineColor)
               .Height(1);

            col.Item().Height(14);
        });
    };

    private static Action<IContainer> ComposeBody(
        List<Sentence> sentences,
        Dictionary<Guid, string> translationMap,
        Dictionary<Guid, string> pronunciationMap) => body =>
    {
        body.Column(col =>
        {
            foreach (var sentence in sentences)
            {
                col.Item().Column(entry =>
                {
                    // § number
                    entry.Item()
                         .PaddingBottom(3)
                         .Text($"§ {sentence.Order + 1}")
                         .FontSize(8)
                         .FontColor(DimColor)
                         .FontFamily("Courier New");

                    // English text
                    entry.Item()
                         .Text(sentence.EnglishText)
                         .FontFamily("Georgia")
                         .FontSize(11)
                         .FontColor("#EBEBEB")
                         .LineHeight(1.65f);

                    // Pronunciation (if requested)
                    if (pronunciationMap.TryGetValue(sentence.Id, out var pronunciation) &&
                        !string.IsNullOrWhiteSpace(pronunciation))
                    {
                        entry.Item()
                             .PaddingTop(4)
                             .Text(pronunciation)
                             .FontFamily("Courier New")
                             .FontSize(9)
                             .FontColor(DimColor)
                             .LineHeight(1.4f);
                    }

                    // Spanish translation (if requested)
                    if (translationMap.TryGetValue(sentence.Id, out var translation) &&
                        !string.IsNullOrWhiteSpace(translation))
                    {
                        entry.Item()
                             .PaddingTop(5)
                             .PaddingLeft(14)
                             .Row(row =>
                             {
                                 row.ConstantItem(2).Background(AccentColor);
                                 row.RelativeItem()
                                    .PaddingLeft(10)
                                    .Text(translation)
                                    .FontFamily("Georgia")
                                    .FontSize(10)
                                    .Italic()
                                    .FontColor(AccentColor)
                                    .LineHeight(1.55f);
                             });
                    }

                    // separator
                    entry.Item()
                         .PaddingTop(12)
                         .PaddingBottom(12)
                         .BorderBottom(1)
                         .BorderColor(LineColor)
                         .Height(1);
                });
            }
        });
    };

    private static Action<IContainer> ComposeFooter() => footer =>
    {
        footer.Column(col =>
        {
            col.Item().Height(2).BorderTop(1).BorderColor(LineColor);

            col.Item()
               .PaddingTop(10)
               .Row(row =>
               {
                   row.RelativeItem()
                      .Text("Bilingual Reader")
                      .FontSize(8)
                      .FontColor(DimColor)
                      .Italic();

                   row.RelativeItem()
                      .AlignRight()
                      .Text(text =>
                      {
                          text.Span("Page ").FontSize(8).FontColor(DimColor);
                          text.CurrentPageNumber().FontSize(8).FontColor(DimColor);
                          text.Span(" of ").FontSize(8).FontColor(DimColor);
                          text.TotalPages().FontSize(8).FontColor(DimColor);
                      });
               });
        });
    };
}

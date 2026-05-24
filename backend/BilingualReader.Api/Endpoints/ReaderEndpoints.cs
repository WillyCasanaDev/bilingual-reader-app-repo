using BilingualReader.Api.Data;
using BilingualReader.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace BilingualReader.Api.Endpoints;

public static class ReaderEndpoints
{
    public static RouteGroupBuilder MapReaderEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/reader").WithTags("Reader");
        group.MapGet("/{bookId:guid}/sentences", GetSentencesAsync);
        group.MapGet("/{bookId:guid}/progress", GetProgressAsync);
        group.MapPut("/{bookId:guid}/progress", UpsertProgressAsync);
        return group;
    }

    private static async Task<IResult> GetSentencesAsync(
        Guid bookId,
        int page = 1,
        int pageSize = 40,
        bool includeTranslation = true,
        bool includePronunciation = false,
        AppDbContext db = default!,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 150);
        var skip = (page - 1) * pageSize;

        var sentenceRows = await db.Sentences
            .Where(x => x.BookId == bookId)
            .OrderBy(x => x.Order)
            .Skip(skip)
            .Take(pageSize)
            .Select(x => new { x.Id, x.Order, x.EnglishText })
            .ToListAsync(cancellationToken);

        if (sentenceRows.Count == 0)
        {
            return Results.Ok(Array.Empty<object>());
        }

        var sentenceIds = sentenceRows.Select(x => x.Id).ToHashSet();
        var layerTypes = new List<SentenceLayerType>();
        if (includeTranslation)
        {
            layerTypes.Add(SentenceLayerType.Translation);
        }

        if (includePronunciation)
        {
            layerTypes.Add(SentenceLayerType.Pronunciation);
        }

        var layers = layerTypes.Count == 0
            ? []
            : await db.SentenceLayers
                .Where(x => sentenceIds.Contains(x.SentenceId) && layerTypes.Contains(x.Type))
                .ToListAsync(cancellationToken);

        var result = sentenceRows.Select(x =>
        {
            var translation = layers.FirstOrDefault(l => l.SentenceId == x.Id && l.Type == SentenceLayerType.Translation)?.Content;
            var pronunciation = layers.FirstOrDefault(l => l.SentenceId == x.Id && l.Type == SentenceLayerType.Pronunciation)?.Content;
            return new
            {
                id = x.Id,
                order = x.Order,
                englishText = x.EnglishText,
                translation,
                pronunciation
            };
        });

        return Results.Ok(result);
    }

    private static async Task<IResult> GetProgressAsync(Guid bookId, AppDbContext db, CancellationToken cancellationToken)
    {
        var progress = await db.ReadingProgresses.FirstOrDefaultAsync(x => x.BookId == bookId, cancellationToken);
        if (progress is null)
        {
            return Results.Ok(new { bookId, currentPage = 1, sentenceIndex = 0, percent = 0m });
        }

        return Results.Ok(progress);
    }

    private static async Task<IResult> UpsertProgressAsync(
        Guid bookId,
        ProgressRequest request,
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        var progress = await db.ReadingProgresses.FirstOrDefaultAsync(x => x.BookId == bookId, cancellationToken);
        if (progress is null)
        {
            progress = new ReadingProgress
            {
                BookId = bookId,
                CurrentPage = request.CurrentPage,
                SentenceIndex = request.SentenceIndex,
                Percent = request.Percent
            };
            db.ReadingProgresses.Add(progress);
        }
        else
        {
            progress.CurrentPage = request.CurrentPage;
            progress.SentenceIndex = request.SentenceIndex;
            progress.Percent = request.Percent;
            progress.UpdatedAtUtc = DateTime.UtcNow;
        }

        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == bookId, cancellationToken);
        if (book is not null)
        {
            book.CurrentSentenceIndex = request.SentenceIndex;
            book.PercentComplete = request.Percent;
            book.UpdatedAtUtc = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(progress);
    }

    public sealed record ProgressRequest(int CurrentPage, int SentenceIndex, decimal Percent);
}

using BilingualReader.Api.Data;
using BilingualReader.Api.Domain;
using BilingualReader.Api.Processing;
using BilingualReader.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using static BilingualReader.Api.Processing.ChapterDetector;

namespace BilingualReader.Api.Endpoints;

public static class BooksEndpoints
{
    public static RouteGroupBuilder MapBooksEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/books").WithTags("Books");

        group.MapPost("/upload", UploadAsync)
            .Accepts<IFormFile>("multipart/form-data")
            .DisableAntiforgery();
        group.MapGet("", ListAsync);
        group.MapGet("/{id:guid}", GetByIdAsync);
        group.MapGet("/{id:guid}/export", ExportPdfAsync);
        group.MapGet("/{id:guid}/chapters", GetChaptersAsync);
        group.MapDelete("/{id:guid}", DeleteAsync);

        return group;
    }

    private static async Task<IResult> UploadAsync(
        IFormFile file,
        [FromForm] bool defaultShowTranslation,
        [FromForm] bool defaultShowPronunciation,
        AppDbContext db,
        IFileStorage storage,
        IProcessingQueue queue,
        CancellationToken cancellationToken)
    {
        if (!file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) ||
            file.ContentType is not ("application/pdf" or "application/octet-stream"))
        {
            return Results.BadRequest("Only PDF files are supported.");
        }

        if (file.Length > 50 * 1024 * 1024)
        {
            return Results.BadRequest("Maximum file size is 50 MB.");
        }

        var fileKey = await storage.SaveAsync(file, cancellationToken);
        var book = new Book
        {
            Title = Path.GetFileNameWithoutExtension(file.FileName),
            FileKey = fileKey,
            DefaultShowTranslation = defaultShowTranslation,
            DefaultShowPronunciation = defaultShowPronunciation
        };
        var job = new ProcessingJob
        {
            BookId = book.Id,
            Status = ProcessingStatus.Queued,
            Stage = ProcessingStage.Extracting,
            Percent = 0
        };

        db.Books.Add(book);
        db.ProcessingJobs.Add(job);
        await db.SaveChangesAsync(cancellationToken);
        await queue.QueueAsync(job.Id, cancellationToken);

        return Results.Ok(new { bookId = book.Id, jobId = job.Id });
    }

    private static async Task<IResult> ListAsync(AppDbContext db, CancellationToken cancellationToken)
    {
        var rows = await db.Books
            .OrderByDescending(x => x.UpdatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.Title,
                status = x.Status.ToString(),
                x.CurrentSentenceIndex,
                x.PercentComplete,
                x.DefaultShowTranslation,
                x.DefaultShowPronunciation,
                x.CreatedAtUtc,
                x.UpdatedAtUtc,
                totalSentences = db.Sentences.Count(s => s.BookId == x.Id)
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(rows);
    }

    private static async Task<IResult> ExportPdfAsync(
        Guid id,
        bool includeTranslation,
        bool includePronunciation,
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        var exporter = new BookPdfExporter(db);
        var pdfBytes = await exporter.ExportAsync(id, includeTranslation, includePronunciation, cancellationToken);

        if (pdfBytes is null) return Results.NotFound();

        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        var safeTitle = Regex.Replace(book?.Title ?? "export", @"[^\w\-]", "_");

        return Results.File(pdfBytes, "application/pdf", $"{safeTitle}_bilingual.pdf");
    }

    private static async Task<IResult> GetChaptersAsync(
        Guid id,
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        var sentences = await db.Sentences
            .Where(x => x.BookId == id)
            .OrderBy(x => x.Order)
            .ToListAsync(cancellationToken);

        if (sentences.Count == 0) return Results.NotFound();

        var chapters = Detect(sentences);
        return Results.Ok(chapters.Select(c => new
        {
            sentenceOrder = c.SentenceOrder,
            label         = c.Label,
            title         = c.Title
        }));
    }

    private static async Task<IResult> GetByIdAsync(Guid id, AppDbContext db, CancellationToken cancellationToken)
    {
        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        return book is null ? Results.NotFound() : Results.Ok(book);
    }

    private static async Task<IResult> DeleteAsync(Guid id, AppDbContext db, CancellationToken cancellationToken)
    {
        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (book is null)
        {
            return Results.NotFound();
        }

        var sentenceIds = await db.Sentences.Where(x => x.BookId == id).Select(x => x.Id).ToListAsync(cancellationToken);
        var layers = db.SentenceLayers.Where(x => sentenceIds.Contains(x.SentenceId));
        db.SentenceLayers.RemoveRange(layers);

        var sentences = db.Sentences.Where(x => x.BookId == id);
        db.Sentences.RemoveRange(sentences);

        var jobs = db.ProcessingJobs.Where(x => x.BookId == id);
        db.ProcessingJobs.RemoveRange(jobs);

        var progress = db.ReadingProgresses.Where(x => x.BookId == id);
        db.ReadingProgresses.RemoveRange(progress);

        db.Books.Remove(book);
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }
}

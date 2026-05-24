using System.Text.Json;
using BilingualReader.Api.Data;
using BilingualReader.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace BilingualReader.Api.Processing;

public sealed class BookProcessingWorker(
    IServiceScopeFactory scopeFactory,
    IProcessingQueue queue,
    ILogger<BookProcessingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var jobId = await queue.DequeueAsync(stoppingToken);

            try
            {
                await ProcessJobAsync(jobId, stoppingToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed processing job {JobId}.", jobId);
            }
        }
    }

    private async Task ProcessJobAsync(Guid jobId, CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var extractor = scope.ServiceProvider.GetRequiredService<IPdfExtractor>();
        var segmenter = scope.ServiceProvider.GetRequiredService<ISentenceSegmenter>();
        var translator = scope.ServiceProvider.GetRequiredService<ITranslationProvider>();
        var pronouncer = scope.ServiceProvider.GetRequiredService<IPronunciationProvider>();
        var storage = scope.ServiceProvider.GetRequiredService<Services.IFileStorage>();

        var job = await db.ProcessingJobs.FirstOrDefaultAsync(x => x.Id == jobId, cancellationToken);
        if (job is null)
        {
            return;
        }

        var book = await db.Books.FirstOrDefaultAsync(x => x.Id == job.BookId, cancellationToken);
        if (book is null)
        {
            return;
        }

        try
        {
            book.Status = BookStatus.Processing;
            job.Status = ProcessingStatus.Running;
            job.Stage = ProcessingStage.Extracting;
            job.Percent = 10;
            job.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(cancellationToken);

            var extraction = await extractor.ExtractAsync(storage.GetPhysicalPath(book.FileKey), cancellationToken);

            job.Stage = ProcessingStage.Segmenting;
            job.Percent = 30;
            job.DiagnosticsJson = JsonSerializer.Serialize(new
            {
                source = extraction.Source,
                extraction.Confidence,
                extraction.Diagnostics
            });
            await db.SaveChangesAsync(cancellationToken);

            var sentences = segmenter.Segment(extraction.Text);
            if (sentences.Count == 0)
            {
                throw new InvalidOperationException("No readable text detected in the uploaded PDF.");
            }

            var entities = sentences.Select((text, index) => new Sentence
            {
                BookId = book.Id,
                Order = index,
                EnglishText = text
            }).ToList();

            db.Sentences.AddRange(entities);
            await db.SaveChangesAsync(cancellationToken);

            job.Stage = ProcessingStage.Translating;
            job.Percent = 60;
            await db.SaveChangesAsync(cancellationToken);

            var translations = await translator.TranslateAsync(sentences, cancellationToken);
            db.SentenceLayers.AddRange(entities.Select((sentence, index) => new SentenceLayer
            {
                SentenceId = sentence.Id,
                Type = SentenceLayerType.Translation,
                Content = translations[Math.Min(index, translations.Count - 1)]
            }));
            await db.SaveChangesAsync(cancellationToken);

            job.Stage = ProcessingStage.Pronouncing;
            job.Percent = 80;
            await db.SaveChangesAsync(cancellationToken);

            var pronunciation = await pronouncer.BuildPronunciationAsync(sentences, cancellationToken);
            db.SentenceLayers.AddRange(entities.Select((sentence, index) => new SentenceLayer
            {
                SentenceId = sentence.Id,
                Type = SentenceLayerType.Pronunciation,
                Content = pronunciation[Math.Min(index, pronunciation.Count - 1)]
            }));
            await db.SaveChangesAsync(cancellationToken);

            job.Stage = ProcessingStage.Ready;
            job.Percent = 100;
            job.Status = ProcessingStatus.Succeeded;
            job.Error = null;
            job.UpdatedAtUtc = DateTime.UtcNow;

            book.Status = BookStatus.Ready;
            book.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            job.Status = ProcessingStatus.Failed;
            job.Error = ex.Message;
            job.UpdatedAtUtc = DateTime.UtcNow;
            book.Status = BookStatus.Failed;
            book.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}

using BilingualReader.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace BilingualReader.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Book> Books => Set<Book>();
    public DbSet<Sentence> Sentences => Set<Sentence>();
    public DbSet<SentenceLayer> SentenceLayers => Set<SentenceLayer>();
    public DbSet<ReadingProgress> ReadingProgresses => Set<ReadingProgress>();
    public DbSet<ProcessingJob> ProcessingJobs => Set<ProcessingJob>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Book>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(240);
            entity.Property(x => x.FileKey).HasMaxLength(512);
            entity.HasIndex(x => x.Status);
            entity.Property(x => x.CreatedAtUtc).HasDefaultValueSql("NOW()");
            entity.Property(x => x.UpdatedAtUtc).HasDefaultValueSql("NOW()");
        });

        modelBuilder.Entity<Sentence>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EnglishText).HasMaxLength(4000);
            entity.HasIndex(x => new { x.BookId, x.Order });
        });

        modelBuilder.Entity<SentenceLayer>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Content).HasMaxLength(4000);
            entity.HasIndex(x => new { x.SentenceId, x.Type }).IsUnique();
        });

        modelBuilder.Entity<ReadingProgress>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.BookId).IsUnique();
        });

        modelBuilder.Entity<ProcessingJob>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.BookId);
            entity.HasIndex(x => new { x.Status, x.UpdatedAtUtc });
            entity.Property(x => x.DiagnosticsJson).HasMaxLength(8000);
        });
    }
}

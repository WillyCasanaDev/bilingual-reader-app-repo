using BilingualReader.Api.Data;
using BilingualReader.Api.Endpoints;
using BilingualReader.Api.Processing;
using BilingualReader.Api.Services;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();

builder.Services.AddDbContext<AppDbContext>(options =>
{
    var connectionString = builder.Configuration.GetConnectionString("Postgres")
        ?? "Host=localhost;Port=5432;Database=bilingual_reader;Username=postgres;Password=postgres";
    options.UseNpgsql(connectionString);
});

builder.Services.AddHttpClient();
builder.Services.AddHttpClient("openai", client =>
{
    client.BaseAddress = new Uri("https://api.openai.com/");
    client.Timeout = TimeSpan.FromMinutes(10);
});
builder.Services.AddSingleton<IFileStorage, LocalFileStorage>();
builder.Services.AddSingleton<IProcessingQueue, InMemoryProcessingQueue>();
builder.Services.AddScoped<IPdfExtractor, PdfExtractor>();
builder.Services.AddScoped<ISentenceSegmenter, SentenceSegmenter>();
builder.Services.AddScoped<ITranslationProvider, OpenAiTranslationProvider>();
builder.Services.AddScoped<IPronunciationProvider, OpenAiPronunciationProvider>();
builder.Services.AddHostedService<BookProcessingWorker>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("mvp", policy =>
    {
        policy.AllowAnyHeader().AllowAnyMethod().AllowAnyOrigin();
    });
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseCors("mvp");

app.MapBooksEndpoints();
app.MapJobsEndpoints();
app.MapReaderEndpoints();

app.Run();

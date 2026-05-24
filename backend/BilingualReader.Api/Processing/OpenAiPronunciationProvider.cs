using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace BilingualReader.Api.Processing;

public sealed class OpenAiPronunciationProvider(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<OpenAiPronunciationProvider> logger) : IPronunciationProvider
{
    private const int BatchSize = 15;

    public async Task<IReadOnlyList<string>> BuildPronunciationAsync(IReadOnlyList<string> englishSentences, CancellationToken cancellationToken)
    {
        var apiKey = configuration["OpenAI:ApiKey"];
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            logger.LogWarning("OpenAI API key missing. Using deterministic fallback pronunciation.");
            return englishSentences.Select(x => $"[{x}]").ToList();
        }

        var results = new List<string>(englishSentences.Count);
        var batches = englishSentences
            .Select((s, i) => (s, i))
            .GroupBy(x => x.i / BatchSize)
            .Select(g => g.Select(x => x.s).ToList())
            .ToList();

        logger.LogInformation("Building pronunciation for {Total} sentences in {Batches} batches.", englishSentences.Count, batches.Count);

        var batchIndex = 0;
        foreach (var batch in batches)
        {
            batchIndex++;
            var pronunciation = await BuildBatchAsync(batch, apiKey, batchIndex, batches.Count, cancellationToken);
            results.AddRange(pronunciation);
        }

        return results;
    }

    private async Task<IReadOnlyList<string>> BuildBatchAsync(
        List<string> batch,
        string apiKey,
        int batchIndex,
        int totalBatches,
        CancellationToken cancellationToken)
    {
        var model = configuration["OpenAI:Model"] ?? "gpt-4.1-mini";
        var client = httpClientFactory.CreateClient("openai");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        var prompt =
            "For each English sentence, write a Spanish-phonetic approximation a Spanish speaker can read aloud to sound like the English. " +
            "Return ONLY a JSON array (same length, same order) of strings. No prose, no markdown, no code fences.";

        var userPayload = JsonSerializer.Serialize(batch);
        var body = new { model, input = $"{prompt}\nInput: {userPayload}" };
        var content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");

        try
        {
            using var response = await client.PostAsync("v1/responses", content, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(cancellationToken);
                logger.LogWarning(
                    "OpenAI pronunciation batch {Index}/{Total} failed with status {Status}. Body: {Body}",
                    batchIndex, totalBatches, response.StatusCode,
                    errorBody[..Math.Min(400, errorBody.Length)]);
                return PadFallback([], batch);
            }

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);
            var text = OpenAiResponseParser.ExtractOutputText(doc.RootElement);

            if (OpenAiResponseParser.TryParseStringArray(text, "pronunciations", out var pronunciation))
            {
                if (pronunciation.Count != batch.Count)
                {
                    logger.LogWarning(
                        "OpenAI pronunciation batch {Index}/{Total} returned {Got} items but expected {Expected}. Padding mismatch.",
                        batchIndex, totalBatches, pronunciation.Count, batch.Count);
                }
                return PadFallback(pronunciation, batch);
            }

            logger.LogWarning(
                "OpenAI pronunciation batch {Index}/{Total} produced unparseable output. Preview: {Preview}",
                batchIndex, totalBatches,
                text is null ? "<null>" : text[..Math.Min(400, text.Length)]);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "OpenAI pronunciation batch {Index}/{Total} threw. Using fallback.", batchIndex, totalBatches);
        }

        return PadFallback([], batch);
    }

    private static List<string> PadFallback(IReadOnlyList<string> pronunciation, IReadOnlyList<string> originals)
    {
        var result = new List<string>(originals.Count);
        for (var i = 0; i < originals.Count; i++)
        {
            if (i < pronunciation.Count && !string.IsNullOrWhiteSpace(pronunciation[i]))
            {
                result.Add(pronunciation[i]);
            }
            else
            {
                result.Add($"[{originals[i]}]");
            }
        }
        return result;
    }
}

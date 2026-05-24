using System.Text.RegularExpressions;

namespace BilingualReader.Api.Processing;

public interface ISentenceSegmenter
{
    IReadOnlyList<string> Segment(string text);
}

public sealed partial class SentenceSegmenter : ISentenceSegmenter
{
    public IReadOnlyList<string> Segment(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return [];
        }

        var normalized = Regex.Replace(text, @"\s+", " ").Trim();
        var chunks = SentenceRegex().Split(normalized)
            .Select(x => x.Trim())
            .Where(x => x.Length >= 3)
            .Take(10000)
            .ToList();

        return chunks;
    }

    [GeneratedRegex(@"(?<=[\.\!\?])\s+")]
    private static partial Regex SentenceRegex();
}

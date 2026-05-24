using System.Text.RegularExpressions;
using BilingualReader.Api.Domain;

namespace BilingualReader.Api.Processing;

public static class ChapterDetector
{
    // Matches sentences that contain "Chapter N" at or near the start.
    // Handles "Chapter 2 Title…" and "Part III: Section Chapter 7 Title…"
    private static readonly Regex ChapterLineRegex = new(
        @"^(?:Part\s+[IVXivx\d]+[:\.]?\s+[\w\s]*?)?Chapter\s+\d+\s",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    // Matches front/back matter headings: Introduction, Foreword, Conclusion, Epilogue, etc.
    private static readonly Regex SectionLineRegex = new(
        @"^(Introduction|Foreword|Preface|Prologue|Conclusion|Epilogue|Afterword)\s*[:.\s]",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    // Captures the chapter number from a sentence
    private static readonly Regex ChapterNumberRegex = new(
        @"Chapter\s+(\d+)\s+(.*)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled | RegexOptions.Singleline);

    // Articles / prepositions allowed lowercase inside a title
    private static readonly HashSet<string> TitleConnectors = new(StringComparer.OrdinalIgnoreCase)
        { "a", "an", "the", "of", "in", "on", "to", "for", "and", "or", "with", "by", "at" };

    // Uppercase words that reliably start prose rather than belonging to a chapter title
    private static readonly HashSet<string> ProseStarters = new(StringComparer.OrdinalIgnoreCase)
        { "when", "think", "sometimes", "before", "after", "like", "all",
          "look", "let", "although", "while", "because", "since", "once",
          "this", "these", "those", "business", "despite", "according",
          "i", "he", "she", "we", "they", "my", "our" };

    private static readonly char[] QuoteChars =
        ['"', '\'', '\u201C', '\u201D', '\u2018', '\u2019'];

    public sealed record BookChapter(int SentenceOrder, string Label, string Title);

    public static List<BookChapter> Detect(IEnumerable<Sentence> sentences)
    {
        var chapters = new List<BookChapter>();
        var seenLabels = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var sentence in sentences)
        {
            var text = sentence.EnglishText.Trim();

            // Front/back matter sections (Introduction, Foreword, Conclusion…)
            var sectionMatch = SectionLineRegex.Match(text);
            if (sectionMatch.Success)
            {
                var sectionLabel = CapitalizeFirst(sectionMatch.Groups[1].Value);
                if (seenLabels.Add(sectionLabel))
                    chapters.Add(new BookChapter(sentence.Order, sectionLabel, sectionLabel));
                continue;
            }

            if (!ChapterLineRegex.IsMatch(text)) continue;

            var (label, title) = ExtractLabelAndTitle(text);
            if (string.IsNullOrWhiteSpace(label)) continue;
            if (!seenLabels.Add(label)) continue;

            // Skip if title is a single lowercase word — almost always an extraction artefact
            if (title.Split(' ').Length == 1 && title.Length > 0 && char.IsLower(title[0])) continue;

            chapters.Add(new BookChapter(sentence.Order, label, title));
        }

        // Sort by sentence position so Introduction always comes before chapters
        chapters.Sort((a, b) => a.SentenceOrder.CompareTo(b.SentenceOrder));

        return chapters;
    }

    private static string CapitalizeFirst(string s) =>
        s.Length == 0 ? s : char.ToUpper(s[0]) + s[1..].ToLower();

    private static (string label, string title) ExtractLabelAndTitle(string text)
    {
        var m = ChapterNumberRegex.Match(text);
        if (!m.Success) return (string.Empty, string.Empty);

        var number = m.Groups[1].Value;
        var label  = $"Chapter {number}";

        // Extract title: take words while they look like a title
        // (stop when we hit a clearly prose word — lowercase non-connector after 1+ title words)
        var rest = m.Groups[2].Value.Trim();
        var words = rest.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var titleWords = new List<string>();

        foreach (var word in words)
        {
            // A word that opens with a quote character starts a speech/prose segment
            if (QuoteChars.Any(q => word.StartsWith(q)) && titleWords.Count >= 1) break;

            var endsQuestion = word.EndsWith('?') || word.EndsWith('!');
            var clean = word.Trim(':', ',', '.', '!', '?', '"', '\u201C', '\u201D', '\u2018', '\u2019');
            if (clean.Length == 0) continue;

            // Normalise for dictionary look-up (strip apostrophes e.g. "Let's" → "Let")
            var baseWord = clean.Split('\'', '\u2019')[0];

            var startsLower    = char.IsLower(clean[0]);
            var isConnector    = TitleConnectors.Contains(clean);
            var isProseStarter = ProseStarters.Contains(baseWord);

            // Stop when we hit a lowercase non-connector or a known prose-starter
            if (titleWords.Count >= 1 && ((startsLower && !isConnector) || isProseStarter))
                break;

            titleWords.Add(clean);

            // A question/exclamation mark ends the title cleanly
            if (endsQuestion) break;
            if (titleWords.Count >= 5) break;
        }

        var title = string.Join(" ", titleWords).TrimEnd(':', ',', '.');
        return (label, string.IsNullOrWhiteSpace(title) ? label : title);
    }
}

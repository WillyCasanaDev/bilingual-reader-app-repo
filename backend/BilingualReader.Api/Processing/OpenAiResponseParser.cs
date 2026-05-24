using System.Text;
using System.Text.Json;

namespace BilingualReader.Api.Processing;

internal static class OpenAiResponseParser
{
    public static string? ExtractOutputText(JsonElement root)
    {
        if (root.TryGetProperty("output_text", out var outputText) &&
            outputText.ValueKind == JsonValueKind.String)
        {
            return outputText.GetString();
        }

        if (!root.TryGetProperty("output", out var output) || output.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        var sb = new StringBuilder();
        foreach (var item in output.EnumerateArray())
        {
            if (!item.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.Array)
            {
                continue;
            }

            foreach (var piece in content.EnumerateArray())
            {
                if (piece.TryGetProperty("type", out var type) &&
                    type.ValueKind == JsonValueKind.String &&
                    type.GetString() == "output_text" &&
                    piece.TryGetProperty("text", out var text) &&
                    text.ValueKind == JsonValueKind.String)
                {
                    sb.AppendLine(text.GetString());
                }
            }
        }

        return sb.Length == 0 ? null : sb.ToString().Trim();
    }

    public static bool TryParseStringArray(
        string? rawText,
        string wrappedPropertyName,
        out List<string> values)
    {
        values = [];
        if (string.IsNullOrWhiteSpace(rawText))
        {
            return false;
        }

        var cleaned = StripCodeFences(rawText);

        if (TryParseJsonArray(cleaned, wrappedPropertyName, out values) && values.Count > 0)
        {
            return true;
        }

        var firstBracket = cleaned.IndexOf('[');
        var lastBracket = cleaned.LastIndexOf(']');
        if (firstBracket >= 0 && lastBracket > firstBracket)
        {
            var sliced = cleaned.Substring(firstBracket, lastBracket - firstBracket + 1);
            if (TryParseJsonArray(sliced, wrappedPropertyName, out values) && values.Count > 0)
            {
                return true;
            }
        }

        return false;
    }

    private static bool TryParseJsonArray(string content, string wrappedPropertyName, out List<string> values)
    {
        values = [];
        try
        {
            using var doc = JsonDocument.Parse(content);
            var root = doc.RootElement;

            if (root.ValueKind == JsonValueKind.Array)
            {
                values = root.EnumerateArray()
                    .Where(x => x.ValueKind == JsonValueKind.String)
                    .Select(x => x.GetString() ?? string.Empty)
                    .ToList();
                return true;
            }

            if (root.ValueKind == JsonValueKind.Object &&
                root.TryGetProperty(wrappedPropertyName, out var wrapped) &&
                wrapped.ValueKind == JsonValueKind.Array)
            {
                values = wrapped.EnumerateArray()
                    .Where(x => x.ValueKind == JsonValueKind.String)
                    .Select(x => x.GetString() ?? string.Empty)
                    .ToList();
                return true;
            }

            return false;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static string StripCodeFences(string input)
    {
        var trimmed = input.Trim();
        if (!trimmed.StartsWith("```", StringComparison.Ordinal))
        {
            return trimmed;
        }

        var lines = trimmed.Split('\n');
        if (lines.Length < 3)
        {
            return trimmed;
        }

        var last = lines[^1].Trim();
        if (!last.StartsWith("```", StringComparison.Ordinal))
        {
            return trimmed;
        }

        return string.Join('\n', lines.Skip(1).Take(lines.Length - 2)).Trim();
    }
}

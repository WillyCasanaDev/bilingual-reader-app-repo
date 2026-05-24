using BilingualReader.Api.Processing;

namespace BilingualReader.Tests.Processing;

public class SentenceSegmenterTests
{
    [Fact]
    public void Segment_SplitsBySentencePunctuation()
    {
        var sut = new SentenceSegmenter();
        var input = "Hello world. This is a test! Is it working? Yes.";

        var sentences = sut.Segment(input);

        Assert.Equal(4, sentences.Count);
        Assert.Equal("Hello world.", sentences[0]);
        Assert.Equal("This is a test!", sentences[1]);
    }
}

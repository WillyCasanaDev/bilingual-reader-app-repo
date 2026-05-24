using BilingualReader.Api.Processing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace BilingualReader.Tests.Processing;

public class OpenAiTranslationProviderTests
{
    [Fact]
    public async Task TranslateAsync_WithoutApiKey_UsesDeterministicFallback()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>())
            .Build();
        var sut = new OpenAiTranslationProvider(
            new EmptyHttpClientFactory(),
            config,
            NullLogger<OpenAiTranslationProvider>.Instance);

        var result = await sut.TranslateAsync(["I read books."], CancellationToken.None);

        Assert.Single(result);
        Assert.Equal("[ES] I read books.", result[0]);
    }

    private sealed class EmptyHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new();
    }
}

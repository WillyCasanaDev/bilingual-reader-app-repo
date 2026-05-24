using System.Text;

namespace BilingualReader.Api.Services;

public sealed class LocalFileStorage(IWebHostEnvironment env) : IFileStorage
{
    private readonly string _root = Path.Combine(env.ContentRootPath, "storage");

    public async Task<string> SaveAsync(IFormFile file, CancellationToken cancellationToken)
    {
        Directory.CreateDirectory(_root);
        var extension = Path.GetExtension(file.FileName);
        var key = $"{Guid.NewGuid():N}{extension}";
        var path = Path.Combine(_root, key);

        await using var stream = File.Create(path);
        await file.CopyToAsync(stream, cancellationToken);
        return key;
    }

    public async Task<string> ReadTextProbeAsync(string fileKey, CancellationToken cancellationToken)
    {
        var path = GetPhysicalPath(fileKey);
        await using var stream = File.OpenRead(path);
        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms, cancellationToken);
        var bytes = ms.ToArray();
        return Encoding.UTF8.GetString(bytes);
    }

    public string GetPhysicalPath(string fileKey) => Path.Combine(_root, fileKey);
}

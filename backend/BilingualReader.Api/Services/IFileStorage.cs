namespace BilingualReader.Api.Services;

public interface IFileStorage
{
    Task<string> SaveAsync(IFormFile file, CancellationToken cancellationToken);
    Task<string> ReadTextProbeAsync(string fileKey, CancellationToken cancellationToken);
    string GetPhysicalPath(string fileKey);
}

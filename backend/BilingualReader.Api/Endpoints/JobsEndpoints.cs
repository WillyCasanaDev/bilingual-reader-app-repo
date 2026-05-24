using BilingualReader.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace BilingualReader.Api.Endpoints;

public static class JobsEndpoints
{
    public static RouteGroupBuilder MapJobsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/jobs").WithTags("Jobs");
        group.MapGet("/{bookId:guid}", GetByBookAsync);
        return group;
    }

    private static async Task<IResult> GetByBookAsync(Guid bookId, AppDbContext db, CancellationToken cancellationToken)
    {
        var job = await db.ProcessingJobs
            .Where(x => x.BookId == bookId)
            .OrderByDescending(x => x.UpdatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.BookId,
                stage = x.Stage.ToString(),
                status = x.Status.ToString(),
                x.Percent,
                x.Error,
                x.DiagnosticsJson,
                x.UpdatedAtUtc
            })
            .FirstOrDefaultAsync(cancellationToken);

        return job is null ? Results.NotFound() : Results.Ok(job);
    }
}

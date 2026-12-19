using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Infrastructure;
public sealed class ApiProblemException(string message, int statusCode = 400) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public class ApiExceptionMiddleware(RequestDelegate next, IWebHostEnvironment environment, ILogger<ApiExceptionMiddleware> logger, IServiceScopeFactory scopes) {
    public async Task Invoke(HttpContext context) {
        try { await next(context); }
        catch (ApiProblemException ex) {
            if (context.Response.HasStarted) throw;
            context.Response.StatusCode = ex.StatusCode;
            await context.Response.WriteAsJsonAsync(new { message = ex.Message });
        }
        catch (Exception ex) {
            logger.LogError(ex, "Unhandled request failure on {Path}", context.Request.Path);
            var error = new ErrorLog { Message = ex.Message, Details = ex.ToString(), Path = context.Request.Path, CreatedUtc = DateTime.UtcNow };
            try {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<MetroShoesDbContext>();
                db.ErrorLogs.Add(error);
                await db.SaveChangesAsync();
            }
            catch (Exception logError) {
                try { await File.AppendAllTextAsync(Path.Combine(environment.ContentRootPath, "error-fallback.log"), $"{DateTime.UtcNow:O} {context.Request.Path} {ex}\n"); }
                catch (Exception fallbackError) { logger.LogError(fallbackError, "Diagnostic fallback failed: {LogError}", logError.Message); }
            }
            if (context.Response.HasStarted) throw;
            context.Response.StatusCode = 500; await context.Response.WriteAsJsonAsync(new { message = "We could not complete that request. Please try again." });
        }
    }
}

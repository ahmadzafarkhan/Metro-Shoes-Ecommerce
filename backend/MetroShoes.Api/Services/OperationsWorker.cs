using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Services;

public sealed class OperationsWorker(IServiceScopeFactory scopes, ILogger<OperationsWorker> logger) : BackgroundService
{
    private DateTime _lastRateAttempt = DateTime.MinValue;
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<MetroShoesDbContext>();
                var workflow = scope.ServiceProvider.GetRequiredService<OrderWorkflow>();
                await using (var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, stoppingToken))
                {
                    var now = DateTime.UtcNow;
                    var overdue = await workflow.Query.Where(o => o.Status == OrderStatus.AwaitingConfirmation &&
                        (o.PaymentMethod == "Bank transfer" ? o.CreatedUtc.AddHours(48) : o.CreatedUtc.AddHours(24)) <= now).ToListAsync(stoppingToken);
                    foreach (var order in overdue) workflow.Cancel(order, "Order confirmation deadline expired.", "System");
                    await db.SaveChangesAsync(stoppingToken);
                    await tx.CommitAsync(stoppingToken);
                }
                var settings = await db.StoreSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Id == 1, stoppingToken);
                if (settings is not null && settings.RateUpdatedUtc < DateTime.UtcNow.AddHours(-24) && _lastRateAttempt < DateTime.UtcNow.AddHours(-1))
                {
                    _lastRateAttempt = DateTime.UtcNow;
                    await scope.ServiceProvider.GetRequiredService<ExchangeRateService>().RefreshAsync(stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { logger.LogWarning(ex, "Background operations will retry."); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}

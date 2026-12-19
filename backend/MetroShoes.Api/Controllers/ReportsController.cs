using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using MetroShoes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Authorize(Policy = "BackOffice"), Route("api/reports")]
public sealed class ReportsController(MetroShoesDbContext db, OrderWorkflow workflow) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<IActionResult> Overview()
    {
        var now = DateTime.UtcNow;
        var orders = await workflow.Query.AsNoTracking().ToListAsync();
        var delivered = orders.Where(o => o.Status == OrderStatus.Delivered).ToList();
        decimal Pkr(Order o, decimal amount) => o.Currency == "GBP" ? amount * o.ExchangeRate : amount;
        var lines = delivered.SelectMany(o => o.Items.Select(i => new { order = o, item = i })).ToList();
        var categorySales = lines.GroupBy(x => x.item.ProductVariant?.Product?.Category?.Name ?? "Other")
            .Select(g => new { name = g.Key, total = g.Sum(x => Pkr(x.order, x.item.UnitPrice * x.item.Quantity)) }).OrderByDescending(x => x.total);
        var bestSellers = lines.GroupBy(x => x.item.ProductName).Select(g => new { name = g.Key, quantity = g.Sum(x => x.item.Quantity) })
            .OrderByDescending(x => x.quantity).Take(10);
        var durations = orders.SelectMany(o =>
        {
            var history = o.StatusHistory.OrderBy(h => h.CreatedUtc).ToArray();
            return history.Zip(history.Skip(1), (current, next) => new { stage = current.Status.ToString(), hours = Math.Max(0, (next.CreatedUtc - current.CreatedUtc).TotalHours) });
        }).GroupBy(x => x.stage).Select(g => new { stage = g.Key, averageHours = Math.Round(g.Average(x => x.hours), 2) });
        var confirmed = orders.Count(o => o.StatusHistory.Any(h => h.Status == OrderStatus.Confirmed) || o.Status is not (OrderStatus.AwaitingConfirmation or OrderStatus.Cancelled));
        var cancelled = orders.Count(o => o.Status == OrderStatus.Cancelled);
        var outcomes = confirmed + orders.Count(o => o.Status == OrderStatus.Cancelled && !o.StatusHistory.Any(h => h.Status == OrderStatus.Confirmed));
        var lowThreshold = await db.StoreSettings.Select(s => s.LowStockThreshold).SingleAsync();
        return Ok(new {
            awaitingConfirmation = orders.Count(o => o.Status == OrderStatus.AwaitingConfirmation),
            dailySales = delivered.Where(o => (o.DeliveredUtc ?? o.CreatedUtc).Date == now.Date).Sum(o => Pkr(o, o.GrandTotal)),
            weeklySales = delivered.Where(o => (o.DeliveredUtc ?? o.CreatedUtc) >= now.AddDays(-7)).Sum(o => Pkr(o, o.GrandTotal)),
            lowStockCount = await db.ProductVariants.CountAsync(v => v.IsActive && v.StockOnHand - v.StockReserved <= lowThreshold),
            ordersByStatus = orders.GroupBy(o => o.Status.ToString()).Select(g => new { name = g.Key, count = g.Count() }),
            categorySales, bestSellers, durations, confirmed, cancelled,
            confirmationPercent = outcomes == 0 ? 0 : Math.Round(confirmed * 100m / outcomes, 2)
        });
    }
}

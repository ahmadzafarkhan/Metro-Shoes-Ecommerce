using System.Text.Json;
using MetroShoes.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Services;

public sealed class ExchangeRateService(HttpClient client, MetroShoesDbContext db)
{
    public async Task<bool> RefreshAsync(CancellationToken token = default)
    {
        try
        {
            client.Timeout = TimeSpan.FromSeconds(10);
            using var response = await client.GetAsync("https://open.er-api.com/v6/latest/GBP", token);
            if (!response.IsSuccessStatusCode) return false;
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(token));
            if (!json.RootElement.TryGetProperty("rates", out var rates) || !rates.TryGetProperty("PKR", out var value) || !value.TryGetDecimal(out var rate) || rate <= 0) return false;
            var settings = await db.StoreSettings.SingleAsync(x => x.Id == 1, token);
            settings.ExchangeRate = rate;
            settings.RateUpdatedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(token);
            return true;
        }
        catch (HttpRequestException) { return false; }
        catch (TaskCanceledException) when (!token.IsCancellationRequested) { return false; }
        catch (JsonException) { return false; }
    }
}

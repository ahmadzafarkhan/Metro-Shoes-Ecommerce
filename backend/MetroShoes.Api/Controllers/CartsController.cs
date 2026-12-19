using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using MetroShoes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Route("api/cart")]
public sealed class CartsController(MetroShoesDbContext db, CartService carts) : ControllerBase
{
    private int CustomerId => User.IsInRole("Customer") ? User.UserId() : 0;
    private static string Currency(string currency) => currency is "PKR" or "GBP" ? currency : throw new ApiProblemException("Invalid currency.");

    [HttpGet("{key}")]
    public async Task<IActionResult> Get(string key, [FromQuery] string currency = "PKR")
    {
        var cart = await carts.ResolveAsync(key, CustomerId, false);
        return Ok(await carts.TotalsAsync(cart, Currency(currency)));
    }

    [HttpGet("{key}/count")]
    public async Task<IActionResult> Count(string key)
    {
        var cart = await carts.ResolveAsync(key, CustomerId, false);
        return Ok(new { count = cart.Items.Sum(i => i.Quantity) });
    }

    [HttpPost("{key}/items")]
    public Task<IActionResult> Add(string key, CartItemRequest request, [FromQuery] string currency = "PKR") =>
        Change(key, request.VariantId, request.Quantity, true, currency);

    [HttpPatch("{key}/items/{variantId:int}")]
    public Task<IActionResult> Update(string key, int variantId, CartItemRequest request, [FromQuery] string currency = "PKR") =>
        Change(key, variantId, request.Quantity, false, currency);

    private async Task<IActionResult> Change(string key, int variantId, int quantity, bool increment, string currency)
    {
        Currency(currency);
        if (quantity is < 1 or > 5) return BadRequest(new { message = "Choose between 1 and 5 of a variant." });
        var variant = await db.ProductVariants.Include(v => v.Product).ThenInclude(p => p!.Category).FirstOrDefaultAsync(v => v.Id == variantId);
        if (variant is null || !variant.IsActive || variant.Product is not { IsActive: true, IsDiscontinued: false } || variant.Product.Category?.IsActive != true)
            return NotFound(new { message = "This product is unavailable." });
        var cart = await carts.ResolveAsync(key, CustomerId);
        var line = cart.Items.FirstOrDefault(x => x.ProductVariantId == variantId);
        var desired = increment ? (line?.Quantity ?? 0) + quantity : quantity;
        if (desired > 5 || desired > variant.AvailableStock) return BadRequest(new { message = $"Maximum available quantity is {Math.Min(5, Math.Max(0, variant.AvailableStock))}." });
        if (line is null) cart.Items.Add(new CartItem { ProductVariantId = variantId, ProductVariant = variant, Quantity = desired, LastSeenPricePkr = variant.Product.SalePricePkr ?? variant.Product.PricePkr });
        else line.Quantity = desired;
        cart.UpdatedUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(await carts.TotalsAsync(cart, currency));
    }

    [HttpDelete("{key}/items/{variantId:int}")]
    public async Task<IActionResult> Remove(string key, int variantId, [FromQuery] string currency = "PKR")
    {
        Currency(currency);
        var cart = await carts.ResolveAsync(key, CustomerId, false);
        var item = cart.Items.FirstOrDefault(i => i.ProductVariantId == variantId);
        if (item is not null)
        {
            db.CartItems.Remove(item);
            cart.Items.Remove(item);
            cart.UpdatedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        return Ok(await carts.TotalsAsync(cart, currency));
    }

    [HttpPost("{key}/promo")]
    public async Task<IActionResult> Promo(string key, PromoRequest request, [FromQuery] string currency = "PKR")
    {
        Currency(currency);
        if (request.Code.Trim().Length > 40) return BadRequest(new { message = "Promo code is too long." });
        var cart = await carts.ResolveAsync(key, CustomerId);
        cart.PromoCode = request.Code.Trim().ToUpperInvariant();
        cart.UpdatedUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(await carts.TotalsAsync(cart, currency));
    }

    [Authorize(Policy = "Customer"), HttpPost("{key}/lock-rate")]
    public async Task<IActionResult> LockRate(string key, [FromQuery] string currency = "PKR")
    {
        Currency(currency);
        var settings = await db.StoreSettings.SingleAsync(s => s.Id == 1);
        var cart = await carts.ResolveAsync(key, CustomerId);
        if (currency == "GBP" && settings.RateUpdatedUtc < DateTime.UtcNow.AddHours(-72))
            return BadRequest(new { message = "UK checkout is unavailable because the exchange rate is older than 72 hours." });
        if (currency == "GBP" && (!cart.LockedRate.HasValue || cart.RateLockedUntilUtc <= DateTime.UtcNow))
        {
            cart.LockedRate = settings.ExchangeRate;
            cart.RateLockedUntilUtc = DateTime.UtcNow.AddMinutes(30);
            await db.SaveChangesAsync();
        }
        return Ok(await carts.TotalsAsync(cart, currency));
    }
}

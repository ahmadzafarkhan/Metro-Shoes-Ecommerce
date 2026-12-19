using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using MetroShoes.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Services;

public sealed class CartService(MetroShoesDbContext db, PricingService pricing)
{
    public IQueryable<Cart> WithItems => db.Carts.Include(c => c.Items)
        .ThenInclude(i => i.ProductVariant).ThenInclude(v => v!.Product).ThenInclude(p => p!.Category);

    public async Task<Cart> ResolveAsync(string key, int userId, bool create = true)
    {
        if (string.IsNullOrWhiteSpace(key) || key.Length > 100) throw new ApiProblemException("Invalid cart key.");
        var cart = userId > 0
            ? await WithItems.Where(c => c.UserId == userId).OrderByDescending(c => c.UpdatedUtc).FirstOrDefaultAsync()
            : await WithItems.FirstOrDefaultAsync(c => c.SessionKey == key && c.UserId == null);
        if (cart is null)
        {
            if (userId == 0 && await db.Carts.AnyAsync(c => c.SessionKey == key))
                throw new ApiProblemException("Sign in to access this saved cart.", 401);
            cart = new Cart { SessionKey = userId > 0 ? Guid.NewGuid().ToString() : key, UserId = userId > 0 ? userId : null };
            if (create) { db.Carts.Add(cart); await db.SaveChangesAsync(); }
        }
        if (cart.Id != 0 && cart.UserId.HasValue && cart.UpdatedUtc < DateTime.UtcNow.AddDays(-30))
        {
            db.CartItems.RemoveRange(cart.Items);
            cart.Items.Clear();
            cart.PromoCode = null;
            cart.LockedRate = null;
            cart.RateLockedUntilUtc = null;
            cart.UpdatedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        return cart;
    }

    public async Task<string?> MergeAsync(int userId, string? guestKey)
    {
        if (string.IsNullOrWhiteSpace(guestKey) || guestKey.Length > 100) return null;
        var guest = await WithItems.FirstOrDefaultAsync(c => c.SessionKey == guestKey && c.UserId == null);
        var account = await WithItems.Where(c => c.UserId == userId).OrderByDescending(c => c.UpdatedUtc).FirstOrDefaultAsync();
        if (account is null && guest is not null)
        {
            guest.UserId = userId;
            guest.UpdatedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync();
            return guest.SessionKey;
        }
        account ??= await ResolveAsync(guestKey, userId);
        if (account.UpdatedUtc < DateTime.UtcNow.AddDays(-30)) account = await ResolveAsync(guestKey, userId);
        if (guest is not null && account.Id != guest.Id)
        {
            foreach (var line in guest.Items)
            {
                var existing = account.Items.FirstOrDefault(i => i.ProductVariantId == line.ProductVariantId);
                var available = Math.Max(0, line.ProductVariant?.AvailableStock ?? 0);
                var quantity = Math.Min(Math.Min(5, available), line.Quantity + (existing?.Quantity ?? 0));
                if (quantity <= 0) continue;
                if (existing is null) account.Items.Add(new CartItem { ProductVariantId = line.ProductVariantId, Quantity = quantity, LastSeenPricePkr = line.LastSeenPricePkr });
                else existing.Quantity = quantity;
            }
            account.PromoCode ??= guest.PromoCode;
            account.UpdatedUtc = DateTime.UtcNow;
            db.Carts.Remove(guest);
            await db.SaveChangesAsync();
        }
        return account.SessionKey;
    }

    public async Task<CartTotals> TotalsAsync(Cart cart, string currency, bool reconcile = true)
    {
        var messages = new List<string>();
        if (reconcile)
        {
            var changed = false;
            foreach (var item in cart.Items.ToList())
            {
                var variant = item.ProductVariant;
                var available = variant is { IsActive: true, Product: { IsActive: true, IsDiscontinued: false, Category.IsActive: true } } ? Math.Min(5, Math.Max(0, variant.AvailableStock)) : 0;
                if (item.Quantity > available)
                {
                    messages.Add($"{variant?.Product?.Name ?? "Item"}: quantity adjusted to {available} based on live stock.");
                    if (available == 0) { db.CartItems.Remove(item); cart.Items.Remove(item); changed = true; continue; }
                    item.Quantity = available;
                    changed = true;
                }
                if (variant?.Product is { } product)
                {
                    var current = product.SalePricePkr ?? product.PricePkr;
                    if (item.LastSeenPricePkr is decimal previous && previous != current)
                        messages.Add($"{product.Name}: price changed from Rs {previous:N2} to Rs {current:N2}.");
                    if (item.LastSeenPricePkr != current) { item.LastSeenPricePkr = current; changed = true; }
                }
            }
            if (changed) await db.SaveChangesAsync();
        }
        var settings = await db.StoreSettings.AsNoTracking().SingleAsync(x => x.Id == 1);
        var rate = cart.LockedRate.HasValue && cart.RateLockedUntilUtc > DateTime.UtcNow ? cart.LockedRate.Value : settings.ExchangeRate;
        var promo = string.IsNullOrWhiteSpace(cart.PromoCode) ? null : await db.PromoCodes.FirstOrDefaultAsync(p => p.Code == cart.PromoCode);
        var userId = cart.UserId;
        var spend = userId.HasValue ? await db.Orders.Where(o => o.UserId == userId && o.Status == OrderStatus.Delivered && o.CreatedUtc >= DateTime.UtcNow.AddYears(-1))
            .SumAsync(o => (decimal?)(o.Currency == "GBP" ? o.GoodsTotal * o.ExchangeRate : o.GoodsTotal)) ?? 0 : 0;
        var uses = userId.HasValue && promo is not null ? await db.Orders.CountAsync(o => o.UserId == userId && o.PromoCode == promo.Code && o.Status != OrderStatus.Cancelled) : 0;
        return pricing.Calculate(cart.Items, currency, promo, settings, spend, uses, rate, cart.PromoCode, messages);
    }
}

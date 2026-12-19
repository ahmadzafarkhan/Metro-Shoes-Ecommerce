using MetroShoes.Api.Models;

namespace MetroShoes.Api.Services;

public sealed class PricingService
{
    public decimal Round(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);
    public decimal Convert(decimal pkr, string currency, decimal rate, decimal margin) =>
        currency == "GBP" ? Round(pkr / rate * (1 + margin / 100)) : Round(pkr);

    public CartTotals Calculate(IEnumerable<CartItem> items, string currency, PromoCode? promo,
        StoreSettings settings, decimal loyaltySpend = 0, int promoUses = 0, decimal? lockedRate = null,
        string? enteredCode = null, List<string>? messages = null)
    {
        var rate = lockedRate ?? settings.ExchangeRate;
        var lines = items.Where(i => i.ProductVariant?.Product is not null && i.Quantity > 0).Select(item =>
        {
            var v = item.ProductVariant!;
            var p = v.Product!;
            return new CartLine(item.ProductVariantId, p.Name, v.Size, v.Colour, item.Quantity,
                Convert(p.SalePricePkr ?? p.PricePkr, currency, rate, settings.ConversionMargin),
                v.AvailableStock, p.ImageKey, p.SalePricePkr is not null);
        }).ToList();
        var subtotal = Round(lines.Sum(x => x.UnitPrice * x.Quantity));
        var fullPrice = Round(lines.Where(x => !x.IsSale).Sum(x => x.UnitPrice * x.Quantity));
        var cap = Round(fullPrice * settings.DiscountCap / 100);
        var eligible = items.Where(i => i.Quantity > 0 && i.ProductVariant?.Product?.SalePricePkr is null && i.ProductVariant?.Product is not null).ToList();
        var hasShoe = eligible.Any(x => x.ProductVariant!.Product!.Category?.Slug == "shoes");
        var bag = hasShoe ? eligible.Where(x => x.ProductVariant!.Product!.Category?.Slug == "handbags")
            .OrderBy(x => x.ProductVariant!.Product!.PricePkr).FirstOrDefault() : null;
        var bundle = bag is null ? 0 : Math.Min(cap, Round(Convert(bag.ProductVariant!.Product!.PricePkr, currency, rate, settings.ConversionMargin) * settings.BundlePercent / 100));
        var tier = loyaltySpend >= settings.GoldThreshold ? "Gold" : loyaltySpend >= settings.SilverThreshold ? "Silver" : "Bronze";
        var loyaltyRate = tier == "Gold" ? settings.GoldPercent : tier == "Silver" ? settings.SilverPercent : 0;
        var loyalty = Math.Min(cap - bundle, Round((fullPrice - bundle) * loyaltyRate / 100));
        var promoDiscount = 0m;
        string? promoError = null;
        if (promo is null && !string.IsNullOrWhiteSpace(enteredCode)) promoError = "Unknown promo code.";
        else if (promo is not null)
        {
            if (!promo.IsActive || promo.StartUtc > DateTime.UtcNow || promo.EndUtc < DateTime.UtcNow) promoError = "This promo code is inactive or expired.";
            else if (promo.UsageLimit > 0 && promo.TimesUsed >= promo.UsageLimit) promoError = "This promo code has reached its usage limit.";
            else if (promo.PerCustomerLimit > 0 && promoUses >= promo.PerCustomerLimit) promoError = "You have reached your usage limit for this code.";
            else if (subtotal - bundle - loyalty < Convert(promo.MinimumSpendPkr, currency, rate, settings.ConversionMargin)) promoError = "This promo code needs a higher spend.";
            else if (fullPrice <= 0) promoError = "Promo codes are not valid on sale items.";
            else
            {
                var remaining = fullPrice - bundle - loyalty;
                var amount = promo.FixedAmountPkr.HasValue ? Convert(promo.FixedAmountPkr.Value, currency, rate, settings.ConversionMargin)
                    : Round(remaining * promo.PercentOff / 100);
                promoDiscount = Math.Max(0, Math.Min(Math.Min(remaining, cap - bundle - loyalty), amount));
            }
        }
        var discounts = Round(bundle + loyalty + promoDiscount);
        var goods = Round(subtotal - discounts);
        var delivery = lines.Count == 0 ? 0 : currency == "GBP" ? goods < 50 ? 4.99m : goods < 100 ? 2.99m : 0 : goods < 5000 ? 250 : goods < 10000 ? 150 : 0;
        var total = Round(goods + delivery);
        var taxRate = currency == "GBP" ? settings.UkTax : settings.PakistanTax;
        var tax = Round(total * taxRate / (100 + taxRate));
        return new CartTotals(lines, subtotal, bundle, loyalty, tier, promoDiscount, discounts, goods, delivery, tax, total, promoError, currency, rate, taxRate, messages ?? []);
    }
}
public record CartLine(int VariantId, string Name, string Size, string Colour, int Quantity, decimal UnitPrice, int AvailableStock, string ImageKey, bool IsSale);
public record CartTotals(List<CartLine> Lines, decimal Subtotal, decimal BundleDiscount, decimal LoyaltyDiscount, string LoyaltyTier,
    decimal PromoDiscount, decimal DiscountTotal, decimal GoodsTotal, decimal Delivery, decimal TaxIncluded, decimal Total,
    string? PromoError, string Currency, decimal ExchangeRate, decimal TaxRate, List<string> Messages);

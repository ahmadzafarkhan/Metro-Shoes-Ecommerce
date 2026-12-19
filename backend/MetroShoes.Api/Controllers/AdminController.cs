using System.ComponentModel.DataAnnotations;
using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using MetroShoes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Authorize(Policy = "Admin"), Route("api/admin")]
public sealed class AdminController(MetroShoesDbContext db, IPasswordHasher<AppUser> passwords, ExchangeRateService rates) : ControllerBase
{
    [HttpGet("categories")]
    public async Task<IActionResult> Categories() => Ok(await db.Categories.Select(c => new { c.Id, c.Name, c.Slug, c.IsActive }).ToListAsync());

    [HttpPost("categories"), HttpPut("categories/{id:int}")]
    public async Task<IActionResult> SaveCategory(CategoryRequest request, int? id = null)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 80 || string.IsNullOrWhiteSpace(request.Slug) || request.Slug.Length > 80)
            return BadRequest(new { message = "Enter the category name and slug." });
        var slug = request.Slug.Trim().ToLowerInvariant();
        if (await db.Categories.AnyAsync(c => c.Slug == slug && c.Id != id)) return Conflict(new { message = "Category slug already exists." });
        var category = id.HasValue ? await db.Categories.FindAsync(id.Value) : new Category();
        if (category is null) return NotFound();
        category.Name = request.Name.Trim(); category.Slug = slug; category.IsActive = request.IsActive;
        if (!id.HasValue) db.Categories.Add(category);
        await db.SaveChangesAsync();
        return Ok(new { category.Id, category.Name, category.Slug, category.IsActive });
    }

    [HttpGet("products")]
    public async Task<IActionResult> Products() => Ok((await db.Products.Include(p => p.Category).Include(p => p.Variants).OrderBy(p => p.Name).ToListAsync()).Select(ProductView));

    [HttpGet("products/{id:int}")]
    public async Task<IActionResult> Product(int id)
    {
        var product = await db.Products.Include(p => p.Category).Include(p => p.Variants).FirstOrDefaultAsync(p => p.Id == id);
        return product is null ? NotFound() : Ok(ProductView(product));
    }

    [HttpPost("products"), HttpPut("products/{id:int}")]
    public async Task<IActionResult> SaveProduct(ProductRequest request, int? id = null)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 160 || string.IsNullOrWhiteSpace(request.ProductCode) || request.ProductCode.Length > 40 ||
            string.IsNullOrWhiteSpace(request.SubCategory) || request.SubCategory.Length > 80 || request.Description.Length > 1000 ||
            request.PricePkr <= 0 || request.SalePricePkr is <= 0 || request.SalePricePkr > request.PricePkr ||
            string.IsNullOrWhiteSpace(request.ImageKey) || request.ImageKey.Length > 40)
            return BadRequest(new { message = "Complete valid product details, price and image." });
        if (!await db.Categories.AnyAsync(c => c.Id == request.CategoryId)) return BadRequest(new { message = "Select an existing category." });
        if (await db.Products.AnyAsync(p => p.ProductCode == request.ProductCode && p.Id != id)) return Conflict(new { message = "Product code already exists." });
        var product = id.HasValue ? await db.Products.Include(p => p.Variants).FirstOrDefaultAsync(p => p.Id == id) : new Product();
        if (product is null) return NotFound();
        product.CategoryId = request.CategoryId; product.Name = request.Name.Trim(); product.ProductCode = request.ProductCode.Trim();
        product.SubCategory = request.SubCategory.Trim(); product.Description = request.Description; product.PricePkr = request.PricePkr;
        product.SalePricePkr = request.SalePricePkr; product.ImageKey = request.ImageKey; product.IsDiscontinued = request.IsDiscontinued;
        product.IsActive = request.IsActive && !request.IsDiscontinued;
        if (!id.HasValue) db.Products.Add(product);
        await db.SaveChangesAsync();
        await db.Entry(product).Reference(p => p.Category).LoadAsync();
        return Ok(ProductView(product));
    }

    [HttpPost("products/{productId:int}/variants"), HttpPut("products/{productId:int}/variants/{id:int}")]
    public async Task<IActionResult> SaveVariant(int productId, VariantRequest request, int? id = null)
    {
        if (string.IsNullOrWhiteSpace(request.Sku) || request.Sku.Length > 60 || request.Size.Length > 30 || string.IsNullOrWhiteSpace(request.Colour) || request.Colour.Length > 50 || request.Material.Length > 80 || request.StockOnHand < 0)
            return BadRequest(new { message = "Enter a SKU, colour and valid stock quantity." });
        if (!await db.Products.AnyAsync(p => p.Id == productId)) return NotFound();
        if (await db.ProductVariants.AnyAsync(v => v.Sku == request.Sku && v.Id != id)) return Conflict(new { message = "SKU already exists." });
        var variant = id.HasValue ? await db.ProductVariants.FirstOrDefaultAsync(v => v.Id == id && v.ProductId == productId) : new ProductVariant { ProductId = productId };
        if (variant is null) return NotFound();
        if (request.StockOnHand < variant.StockReserved || (!request.IsActive && variant.StockReserved > 0)) return BadRequest(new { message = "Stock is currently reserved for an order." });
        var adjustment = request.StockOnHand - variant.StockOnHand;
        variant.Sku = request.Sku; variant.Size = request.Size; variant.Colour = request.Colour; variant.Material = request.Material;
        variant.StockOnHand = request.StockOnHand; variant.IsActive = request.IsActive;
        if (!id.HasValue) db.ProductVariants.Add(variant);
        await db.SaveChangesAsync();
        if (adjustment != 0)
        {
            db.StockMovements.Add(new StockMovement { ProductVariantId = variant.Id, Type = StockMovementType.Adjustment, Quantity = adjustment, Reason = "Catalogue variant stock adjustment", PerformedBy = User.Identity!.Name! });
            await db.SaveChangesAsync();
        }
        return Ok(new { variant.Id, variant.Sku, variant.StockOnHand, variant.StockReserved, variant.IsActive });
    }

    [HttpGet("promos")]
    public async Task<IActionResult> Promos() => Ok(await db.PromoCodes.OrderBy(p => p.Code).ToListAsync());

    [HttpPost("promos"), HttpPut("promos/{id:int}")]
    public async Task<IActionResult> SavePromo(PromoAdminRequest request, int? id = null)
    {
        var code = request.Code.Trim().ToUpperInvariant();
        if (code.Length is < 1 or > 40 || !code.All(c => char.IsLetterOrDigit(c) || c == '-') || request.EndUtc <= request.StartUtc ||
            (request.FixedAmountPkr.HasValue ? request.FixedAmountPkr <= 0 : request.PercentOff <= 0 || request.PercentOff > 100) ||
            request.MinimumSpendPkr < 0 || request.UsageLimit < 0 || request.PerCustomerLimit < 0)
            return BadRequest(new { message = "Check promo code, dates, discount and usage limits." });
        if (await db.PromoCodes.AnyAsync(p => p.Code == code && p.Id != id)) return Conflict(new { message = "Promo code already exists." });
        var promo = id.HasValue ? await db.PromoCodes.FindAsync(id.Value) : new PromoCode();
        if (promo is null) return NotFound();
        promo.Code = code; promo.PercentOff = request.FixedAmountPkr.HasValue ? 0 : request.PercentOff; promo.FixedAmountPkr = request.FixedAmountPkr;
        promo.MinimumSpendPkr = request.MinimumSpendPkr; promo.StartUtc = request.StartUtc; promo.EndUtc = request.EndUtc;
        promo.UsageLimit = request.UsageLimit; promo.PerCustomerLimit = request.PerCustomerLimit; promo.IsActive = request.IsActive;
        if (!id.HasValue) db.PromoCodes.Add(promo);
        await db.SaveChangesAsync();
        return Ok(promo);
    }

    [HttpGet("settings")]
    public async Task<IActionResult> Settings() => Ok(await db.StoreSettings.SingleAsync(s => s.Id == 1));

    [HttpPut("settings")]
    public async Task<IActionResult> SaveSettings(StoreSettings request)
    {
        if (request.ExchangeRate <= 0 || request.ConversionMargin is < 0 or > 100 || request.PakistanTax is < 0 or > 100 || request.UkTax is < 0 or > 100 ||
            request.PkrMinimum < 0 || request.PkrMaximum < request.PkrMinimum || request.GbpMinimum < 0 || request.GbpMaximum < request.GbpMinimum ||
            request.SilverThreshold < 0 || request.GoldThreshold < request.SilverThreshold || request.DiscountCap is < 0 or > 100 ||
            request.BundlePercent is < 0 or > 100 || request.SilverPercent is < 0 or > 100 || request.GoldPercent is < 0 or > 100 || request.LowStockThreshold < 0)
            return BadRequest(new { message = "Enter valid currencies, limits, tax rates and thresholds." });
        var settings = await db.StoreSettings.SingleAsync(s => s.Id == 1);
        request.Id = 1;
        request.RateUpdatedUtc = settings.ExchangeRate != request.ExchangeRate ? DateTime.UtcNow : settings.RateUpdatedUtc;
        db.Entry(settings).CurrentValues.SetValues(request);
        await db.SaveChangesAsync();
        return Ok(settings);
    }

    [HttpPost("settings/refresh-rate")]
    public async Task<IActionResult> RefreshRate() => await rates.RefreshAsync() ? Ok(await db.StoreSettings.SingleAsync()) :
        StatusCode(503, new { message = "Live rate provider unavailable. Last stored rate is retained." });

    [HttpGet("users")]
    public async Task<IActionResult> Users() => Ok((await db.Users.OrderBy(u => u.FullName).ToListAsync()).Select(UserView));

    [HttpPost("users")]
    public async Task<IActionResult> CreateStaff(StaffCreateRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (request.Role is not (2 or 3) || !ValidRole(request.Role, request.StaffFunction) || !AuthController.ValidPassword(request.Password) ||
            !new EmailAddressAttribute().IsValid(email) || email.Length > 256 || string.IsNullOrWhiteSpace(request.FullName) ||
            request.FullName.Length > 120 || !AuthController.ValidMobile("Pakistan", request.Mobile))
            return BadRequest(new { message = "Check the staff role, name, email, mobile and password." });
        if (await db.Users.AnyAsync(u => u.Email == email)) return Conflict(new { message = "Email already exists." });
        var user = new AppUser { FullName = request.FullName, Email = email, Mobile = request.Mobile, Region = "Pakistan", Role = (UserRole)request.Role,
            StaffFunction = (StaffFunction?)request.StaffFunction, EmailVerified = true };
        user.PasswordHash = passwords.HashPassword(user, request.Password);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return Ok(UserView(user));
    }

    [HttpPut("users/{id:int}/role")]
    public async Task<IActionResult> ChangeRole(int id, RoleRequest request)
    {
        if (!ValidRole(request.Role, request.StaffFunction)) return BadRequest(new { message = "Assign a valid role and staff responsibility." });
        var user = await db.Users.FindAsync(id);
        if (user is null) return NotFound();
        if (id == User.UserId()) return BadRequest(new { message = "You cannot change your own admin access." });
        if (user.Role == UserRole.Admin && (!request.IsActive || request.Role != 3) && await db.Users.CountAsync(u => u.Role == UserRole.Admin && u.IsActive) <= 1)
            return BadRequest(new { message = "At least one active administrator is required." });
        user.Role = (UserRole)request.Role; user.StaffFunction = (StaffFunction?)request.StaffFunction; user.IsActive = request.IsActive;
        await db.UserSessions.Where(s => s.UserId == id).ExecuteDeleteAsync();
        await db.SaveChangesAsync();
        return Ok(UserView(user));
    }

    [HttpGet("diagnostics")]
    public async Task<IActionResult> Diagnostics() => Ok(await db.ErrorLogs.OrderByDescending(e => e.CreatedUtc).Take(100).Select(e => new { e.Id, e.Message, e.Path, e.CreatedUtc }).ToListAsync());

    private static bool ValidRole(int role, int? function) => role is 1 or 2 or 3 && (role == 2 ? function is 1 or 2 : function is null);
    private static object UserView(AppUser u) => new { u.Id, u.FullName, u.Email, u.Mobile, role = (int)u.Role, roleName = u.Role.ToString(), staffFunction = (int?)u.StaffFunction, u.IsActive, u.EmailVerified };
    private static object ProductView(Product p) => new { p.Id, p.CategoryId, category = p.Category?.Name, p.Name, p.ProductCode, p.SubCategory, p.Description, p.PricePkr, p.SalePricePkr, p.ImageKey,
        p.IsActive, p.IsDiscontinued, variants = p.Variants.Select(v => new { v.Id, v.Sku, v.Size, v.Colour, v.Material, v.StockOnHand, v.StockReserved, v.IsActive, availableStock = v.AvailableStock }) };
}

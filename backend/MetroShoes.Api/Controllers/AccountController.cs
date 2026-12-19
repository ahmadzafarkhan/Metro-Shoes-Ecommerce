using System.Text.RegularExpressions;
using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Authorize(Policy = "Customer"), Route("api/account")]
public sealed class AccountController(MetroShoesDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var user = await db.Users.FindAsync(User.UserId());
        if (user is null) return Unauthorized();
        var addresses = await db.Addresses.Where(a => a.UserId == user.Id).ToListAsync();
        var notifications = await db.CustomerNotifications.Where(n => n.UserId == user.Id).OrderByDescending(n => n.CreatedUtc).Take(50).ToListAsync();
        return Ok(new { user = AuthController.Profile(user), addresses = addresses.Select(ProjectAddress), notifications });
    }

    [HttpPut("profile")]
    public async Task<IActionResult> Profile(ProfileRequest request)
    {
        var user = await db.Users.FindAsync(User.UserId());
        if (user is null) return Unauthorized();
        if (string.IsNullOrWhiteSpace(request.FullName) || request.FullName.Length > 120 || !AuthController.ValidMobile(request.Region, request.Mobile))
            return BadRequest(new { message = "Enter a valid name, region and mobile number." });
        user.FullName = request.FullName.Trim(); user.Mobile = request.Mobile; user.Region = request.Region;
        await db.SaveChangesAsync();
        return Ok(AuthController.Profile(user));
    }

    [HttpPost("addresses")]
    public async Task<IActionResult> AddAddress(AddressRequest request)
    {
        if (await db.Addresses.CountAsync(a => a.UserId == User.UserId()) >= 5) return BadRequest(new { message = "You can save at most five addresses." });
        var address = new Address { UserId = User.UserId() };
        ApplyAddress(address, request);
        db.Addresses.Add(address);
        await db.SaveChangesAsync();
        return Ok(ProjectAddress(address));
    }

    [HttpPut("addresses/{id:int}")]
    public async Task<IActionResult> UpdateAddress(int id, AddressRequest request)
    {
        var address = await db.Addresses.FirstOrDefaultAsync(a => a.Id == id && a.UserId == User.UserId());
        if (address is null) return NotFound();
        ApplyAddress(address, request);
        await db.SaveChangesAsync();
        return Ok(ProjectAddress(address));
    }

    [HttpDelete("addresses/{id:int}")]
    public async Task<IActionResult> DeleteAddress(int id)
    {
        await db.Addresses.Where(a => a.Id == id && a.UserId == User.UserId()).ExecuteDeleteAsync();
        return Ok(new { message = "Address removed." });
    }

    [HttpGet("wishlist")]
    public async Task<IActionResult> Wishlist()
    {
        var items = await db.WishlistItems.Include(w => w.Product).ThenInclude(p => p!.Category)
            .Include(w => w.Product).ThenInclude(p => p!.Variants).Where(w => w.UserId == User.UserId() && w.Product!.IsActive && !w.Product.IsDiscontinued && w.Product.Category!.IsActive).ToListAsync();
        return Ok(items.Select(w => ProductsController.Project(w.Product!)));
    }

    [HttpPost("wishlist/{productId:int}")]
    public async Task<IActionResult> WishlistAdd(int productId)
    {
        if (!await db.Products.AnyAsync(p => p.Id == productId && p.IsActive && !p.IsDiscontinued && p.Category!.IsActive)) return NotFound();
        if (!await db.WishlistItems.AnyAsync(w => w.UserId == User.UserId() && w.ProductId == productId))
        {
            db.WishlistItems.Add(new WishlistItem { UserId = User.UserId(), ProductId = productId });
            await db.SaveChangesAsync();
        }
        return Ok(new { message = "Saved to wishlist." });
    }

    [HttpDelete("wishlist/{productId:int}")]
    public async Task<IActionResult> WishlistRemove(int productId)
    {
        await db.WishlistItems.Where(w => w.UserId == User.UserId() && w.ProductId == productId).ExecuteDeleteAsync();
        return Ok(new { message = "Removed from wishlist." });
    }

    [HttpPost("notifications/read")]
    public async Task<IActionResult> ReadNotifications()
    {
        await db.CustomerNotifications.Where(n => n.UserId == User.UserId() && !n.IsRead).ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
        return Ok(new { message = "Notifications marked as read." });
    }

    private static object ProjectAddress(Address a) => new { a.Id, a.Label, a.Line1, a.City, a.ProvinceOrPostcode, a.Country };
    private static void ApplyAddress(Address address, AddressRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Label) || request.Label.Length > 40 ||
            string.IsNullOrWhiteSpace(request.Line1) || request.Line1.Length > 200 ||
            string.IsNullOrWhiteSpace(request.City) || request.City.Length > 80 ||
            string.IsNullOrWhiteSpace(request.ProvinceOrPostcode) || request.ProvinceOrPostcode.Length > 40 ||
            request.Country is not ("Pakistan" or "United Kingdom"))
            throw new ApiProblemException("Complete all required address fields.");
        if (request.Country == "United Kingdom" && !Regex.IsMatch(request.ProvinceOrPostcode.Trim(), @"^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$", RegexOptions.IgnoreCase))
            throw new ApiProblemException("Enter a valid UK postcode.");
        address.Label = request.Label.Trim(); address.Line1 = request.Line1.Trim(); address.City = request.City.Trim();
        address.ProvinceOrPostcode = request.ProvinceOrPostcode.Trim(); address.Country = request.Country;
    }
}

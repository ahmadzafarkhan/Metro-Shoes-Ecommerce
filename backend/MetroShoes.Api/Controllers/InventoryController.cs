using System.Data;
using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Authorize(Policy = "BackOffice"), Route("api/inventory")]
public sealed class InventoryController(MetroShoesDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var threshold = await db.StoreSettings.Select(s => s.LowStockThreshold).SingleAsync();
        var variants = await db.ProductVariants.Include(v => v.Product).ThenInclude(p => p!.Category).OrderBy(v => v.Sku).ToListAsync();
        return Ok(new { threshold, variants = variants.Select(v => new { v.Id, v.Sku, v.ProductId, v.Product!.Name, category = v.Product.Category!.Name, v.Size, v.Colour, v.Material, v.StockOnHand, v.StockReserved, available = v.AvailableStock, v.IsActive }) });
    }

    [HttpGet("history")]
    public async Task<IActionResult> History([FromQuery] int? variantId)
    {
        var moves = await db.StockMovements.Where(m => variantId == null || m.ProductVariantId == variantId)
            .Join(db.ProductVariants, m => m.ProductVariantId, v => v.Id, (m, v) => new { m.Id, m.ProductVariantId, v.Sku, type = m.Type.ToString(), m.Quantity, m.Reason, m.RelatedOrderNumber, m.PerformedBy, m.CreatedUtc })
            .OrderByDescending(m => m.CreatedUtc).Take(300).ToListAsync();
        return Ok(moves);
    }

    [HttpPost("adjust")]
    public async Task<IActionResult> Adjust(StockAdjustmentRequest request)
    {
        if (!Enum.TryParse<StockMovementType>(request.Type, true, out var type) || type is not (StockMovementType.SupplierDelivery or StockMovementType.StoreSale or StockMovementType.Adjustment))
            return BadRequest(new { message = "Select a valid stock movement type." });
        if (type == StockMovementType.SupplierDelivery && !User.IsOperator(StaffFunction.WarehouseDispatch) ||
            type != StockMovementType.SupplierDelivery && !User.IsInRole("Admin")) return Forbid();
        if (request.Quantity == 0 || Math.Abs((long)request.Quantity) > 100000 || string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Length > 300)
            return BadRequest(new { message = "Enter a non-zero quantity and a reason." });
        var quantity = type == StockMovementType.StoreSale ? -Math.Abs(request.Quantity) : type == StockMovementType.SupplierDelivery ? Math.Abs(request.Quantity) : request.Quantity;
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var variant = await db.ProductVariants.FindAsync(request.VariantId);
        if (variant is null) return NotFound();
        if (variant.StockOnHand + quantity < variant.StockReserved) return BadRequest(new { message = "Movement would use stock reserved for an order." });
        variant.StockOnHand += quantity;
        db.StockMovements.Add(new StockMovement { ProductVariantId = variant.Id, Type = type, Quantity = quantity, Reason = request.Reason.Trim(), PerformedBy = User.Identity!.Name! });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(new { variant.Id, variant.StockOnHand, variant.StockReserved, available = variant.AvailableStock });
    }
}

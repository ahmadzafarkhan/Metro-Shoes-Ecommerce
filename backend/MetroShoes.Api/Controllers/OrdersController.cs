using System.Data;
using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using MetroShoes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Route("api/orders")]
public sealed class OrdersController(MetroShoesDbContext db, PricingService pricing, CartService carts, OrderWorkflow workflow) : ControllerBase
{
    private string Actor => User.Identity?.Name ?? "System";

    [Authorize(Policy = "Customer"), HttpPost("checkout/{key}")]
    public async Task<IActionResult> Checkout(string key, CheckoutRequest request)
    {
        var user = await db.Users.FindAsync(User.UserId());
        if (user is null || !user.EmailVerified) return BadRequest(new { message = "Verify your email before placing an order." });
        var country = request.Country ?? (request.Currency == "GBP" ? "United Kingdom" : "Pakistan");
        if (country is not ("Pakistan" or "United Kingdom") || request.Currency != (country == "Pakistan" ? "PKR" : "GBP"))
            return BadRequest(new { message = "Currency must match the delivery country." });
        if (string.IsNullOrWhiteSpace(request.DeliveryAddress) || request.DeliveryAddress.Length > 500)
            return BadRequest(new { message = "Enter a valid delivery address." });
        if (request.PaymentMethod is not ("Card" or "Cash on delivery" or "Bank transfer") ||
            (request.Currency == "GBP" && request.PaymentMethod != "Card"))
            return BadRequest(new { message = "This payment method is not available in your region." });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var settings = await db.StoreSettings.SingleAsync(s => s.Id == 1);
        var cart = await carts.ResolveAsync(key, user.Id, false);
        if (cart.Items.Count == 0) return BadRequest(new { message = "Your cart is empty." });
        if (request.Currency == "GBP" && settings.RateUpdatedUtc < DateTime.UtcNow.AddHours(-72))
            return BadRequest(new { message = "UK checkout is unavailable because the exchange rate is older than 72 hours." });
        if (request.Currency == "GBP" && (!cart.LockedRate.HasValue || cart.RateLockedUntilUtc <= DateTime.UtcNow))
            return BadRequest(new { message = "Your exchange rate lock has expired. Refresh checkout." });
        foreach (var item in cart.Items)
            if (item.ProductVariant is not { IsActive: true, Product: { IsActive: true, IsDiscontinued: false, Category.IsActive: true } } v || v.AvailableStock < item.Quantity || item.Quantity > 5)
                return Conflict(new { message = "Stock has changed. Refresh your cart before checkout." });
        var totals = await carts.TotalsAsync(cart, request.Currency, false);
        if (totals.PromoError is not null) return BadRequest(new { message = totals.PromoError });
        var min = request.Currency == "GBP" ? settings.GbpMinimum : settings.PkrMinimum;
        var max = request.Currency == "GBP" ? settings.GbpMaximum : settings.PkrMaximum;
        if (totals.GoodsTotal < min || totals.GoodsTotal > max) return BadRequest(new { message = "Your order is outside the regional order limits." });
        var cod = request.PaymentMethod == "Cash on delivery";
        if (cod && totals.GoodsTotal > 50000) return BadRequest(new { message = "Cash on delivery is limited to Rs 50,000." });
        var delivery = totals.Delivery + (cod ? 100 : 0);
        var grandTotal = pricing.Round(totals.GoodsTotal + delivery);
        var taxRate = request.Currency == "GBP" ? settings.UkTax : settings.PakistanTax;
        var order = new Order {
            OrderNumber = $"MS-{DateTime.UtcNow:yyyyMMdd}-{(await db.Orders.CountAsync() + 1001):D4}",
            UserId = user.Id, User = user, Currency = request.Currency, ExchangeRate = totals.ExchangeRate, GoodsTotal = totals.GoodsTotal,
            DiscountTotal = totals.DiscountTotal, DeliveryCharge = delivery, TaxIncluded = pricing.Round(grandTotal * taxRate / (100 + taxRate)),
            GrandTotal = grandTotal, PaymentMethod = request.PaymentMethod, PaymentState = request.PaymentMethod == "Card" ? "Paid" : "Pending",
            PaymentToken = request.PaymentMethod == "Card" ? $"sandbox-{Guid.NewGuid():N}" : null,
            PaymentLast4 = request.PaymentMethod == "Card" ? "4242" : null,
            DeliveryAddress = request.DeliveryAddress.Trim(), PromoCode = totals.PromoDiscount > 0 ? cart.PromoCode : null
        };
        foreach (var item in cart.Items)
        {
            var v = item.ProductVariant!;
            var product = v.Product!;
            v.StockReserved += item.Quantity;
            order.Items.Add(new OrderItem { ProductVariantId = v.Id, ProductVariant = v, ProductName = product.Name, VariantDescription = $"{v.Colour} / {v.Size}",
                UnitPrice = pricing.Convert(product.SalePricePkr ?? product.PricePkr, request.Currency, totals.ExchangeRate, settings.ConversionMargin), Quantity = item.Quantity, IsSale = product.SalePricePkr.HasValue });
            db.StockMovements.Add(new StockMovement { ProductVariantId = v.Id, Type = StockMovementType.OrderReserved, Quantity = item.Quantity,
                Reason = "Stock reserved for new order", RelatedOrderNumber = order.OrderNumber });
        }
        workflow.Record(order, OrderStatus.AwaitingConfirmation, "Order received. We will contact you to confirm.", "System");
        db.Orders.Add(order);
        db.CartItems.RemoveRange(cart.Items);
        cart.Items.Clear(); cart.PromoCode = null; cart.LockedRate = null; cart.RateLockedUntilUtc = null;
        cart.UpdatedUtc = DateTime.UtcNow;
        if (order.PromoCode is not null)
        {
            var promo = await db.PromoCodes.SingleAsync(p => p.Code == order.PromoCode);
            promo.TimesUsed++;
        }
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Customer"), HttpGet("history/{email?}")]
    public async Task<IActionResult> History(string? email = null)
    {
        var orders = await workflow.Query.Where(o => o.UserId == User.UserId()).OrderByDescending(o => o.CreatedUtc).ToListAsync();
        return Ok(orders.Select(OrderWorkflow.Project));
    }

    [Authorize, HttpGet("track/{orderNumber}")]
    public async Task<IActionResult> Track(string orderNumber)
    {
        var order = await workflow.FindAsync(orderNumber);
        if (order is null || (User.IsInRole("Customer") && order.UserId != User.UserId())) return NotFound(new { message = "Order not found." });
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "BackOffice"), HttpGet("staff")]
    public async Task<IActionResult> Staff()
    {
        var orders = await workflow.Query.OrderByDescending(o => o.CreatedUtc).ToListAsync();
        var threshold = await db.StoreSettings.Select(s => s.LowStockThreshold).SingleAsync();
        var low = await db.ProductVariants.Include(v => v.Product).Where(v => v.IsActive && v.StockOnHand - v.StockReserved <= threshold).ToListAsync();
        return Ok(new { orders = orders.Select(OrderWorkflow.Project), lowStock = low.Select(v => new { v.Id, v.Sku, v.Product!.Name, v.Colour, v.Size, available = v.AvailableStock }) });
    }

    [Authorize(Policy = "OrderHandler"), HttpPost("{number}/contact")]
    public async Task<IActionResult> Contact(string number, ContactAttemptRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        if (order.Status != OrderStatus.AwaitingConfirmation || order.ContactAttempts.Count >= 3 || OrderWorkflow.ConfirmationDeadline(order) <= DateTime.UtcNow)
            return BadRequest(new { message = "This order is no longer eligible for confirmation." });
        if (request.Method is not ("Phone" or "Email" or "SMS") || (order.PaymentMethod != "Card" && request.Method != "Phone"))
            return BadRequest(new { message = "COD and bank-transfer orders must be confirmed by phone." });
        if (request.Outcome is not ("Confirmed" or "Amended" or "Cancelled by customer" or "No response") || request.Notes.Length > 1000)
            return BadRequest(new { message = "Choose a valid contact outcome and notes." });
        order.ContactAttempts.Add(new ContactAttempt { Method = request.Method, Outcome = request.Outcome, Notes = request.Notes, StaffName = Actor });
        if (request.Outcome == "Confirmed") workflow.Confirm(order, Actor);
        else if (request.Outcome == "Cancelled by customer") workflow.Cancel(order, "Cancelled by customer during confirmation.", Actor);
        else if (request.Outcome == "No response" && order.ContactAttempts.Count >= 3) workflow.Cancel(order, "No response after three contact attempts.", Actor);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "OrderHandler"), HttpPost("{number}/bank-payment")]
    public async Task<IActionResult> BankPayment(string number)
    {
        var order = await RequireOrder(number);
        if (order.PaymentMethod != "Bank transfer" || order.Status != OrderStatus.AwaitingConfirmation) return BadRequest(new { message = "This order cannot receive a bank payment." });
        order.PaymentState = "Paid";
        workflow.Notify(order, "Payment received", "Bank transfer recorded.");
        await db.SaveChangesAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "OrderHandler"), HttpPatch("{number}/amend")]
    public async Task<IActionResult> Amend(string number, AmendOrderRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        if (order.Status != OrderStatus.AwaitingConfirmation || request.Items.Count != order.Items.Count ||
            request.Items.Select(i => i.ItemId).Distinct().Count() != request.Items.Count ||
            string.IsNullOrWhiteSpace(request.DeliveryAddress) || request.DeliveryAddress.Length > 500)
            return BadRequest(new { message = "Supply all order items and a valid address while awaiting confirmation." });
        foreach (var line in order.Items.ToList())
        {
            var change = request.Items.SingleOrDefault(i => i.ItemId == line.Id);
            if (change is null || change.Quantity < 0 || change.Quantity > line.Quantity) return BadRequest(new { message = "Amendments can only remove or reduce quantities." });
            var reduction = line.Quantity - change.Quantity;
            if (reduction > 0)
            {
                line.ProductVariant!.StockReserved = Math.Max(0, line.ProductVariant.StockReserved - reduction);
                workflow.Movement(order, line, StockMovementType.OrderCancelled, reduction, "Order amendment released stock", Actor);
            }
            line.Quantity = change.Quantity;
            if (line.Quantity == 0) { db.OrderItems.Remove(line); order.Items.Remove(line); }
        }
        if (order.Items.Count == 0) return BadRequest(new { message = "Cancel the order if all items must be removed." });
        var settings = await db.StoreSettings.SingleAsync();
        var lines = order.Items.Select(i => new CartItem { ProductVariantId = i.ProductVariantId, ProductVariant = i.ProductVariant, Quantity = i.Quantity });
        var promo = await db.PromoCodes.FirstOrDefaultAsync(p => p.Code == order.PromoCode);
        var spend = await db.Orders.Where(o => o.UserId == order.UserId && o.Status == OrderStatus.Delivered && o.CreatedUtc >= DateTime.UtcNow.AddYears(-1))
            .SumAsync(o => (decimal?)(o.Currency == "GBP" ? o.GoodsTotal * o.ExchangeRate : o.GoodsTotal)) ?? 0;
        var total = pricing.Calculate(lines, order.Currency, promo, settings, spend, lockedRate: order.ExchangeRate);
        order.GoodsTotal = total.GoodsTotal; order.DiscountTotal = total.DiscountTotal;
        order.DeliveryCharge = total.Delivery + (order.PaymentMethod == "Cash on delivery" ? 100 : 0);
        order.GrandTotal = pricing.Round(order.GoodsTotal + order.DeliveryCharge);
        var tax = order.Currency == "GBP" ? settings.UkTax : settings.PakistanTax;
        order.TaxIncluded = pricing.Round(order.GrandTotal * tax / (100 + tax));
        order.DeliveryAddress = request.DeliveryAddress.Trim();
        workflow.Record(order, order.Status, "Order amended and totals recalculated.", Actor);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Warehouse"), HttpPatch("{number}/pick")]
    public async Task<IActionResult> Pick(string number, PickRequest request)
    {
        var order = await RequireOrder(number);
        if (order.Status != OrderStatus.PickingPacking) return BadRequest(new { message = "Start picking before recording picked quantities." });
        var item = order.Items.FirstOrDefault(i => i.Id == request.ItemId);
        if (item is null || request.Quantity < 0 || request.Quantity > item.Quantity) return BadRequest(new { message = "Invalid pick quantity." });
        item.PickedQuantity = request.Quantity;
        await db.SaveChangesAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Warehouse"), HttpPatch("{number}/status")]
    public async Task<IActionResult> Status(string number, OrderStatusRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        if (!Enum.TryParse<OrderStatus>(request.Status, true, out var next) || !Enum.IsDefined(next) || request.Note.Length > 500)
            return BadRequest(new { message = "Invalid order status or note." });
        workflow.ChangeStage(order, next, request.Note, Actor, request.CourierName, request.TrackingNumber);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize, HttpPost("{number}/cancel")]
    public async Task<IActionResult> Cancel(string number, CancelRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        if (User.IsInRole("Customer"))
        {
            if (order.UserId != User.UserId()) return NotFound();
            if (order.Status is not (OrderStatus.AwaitingConfirmation or OrderStatus.Confirmed)) return BadRequest(new { message = "Contact customer service to cancel after picking starts." });
        }
        else if (!User.IsOperator(StaffFunction.OrderHandler)) return Forbid();
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Length > 250) return BadRequest(new { message = "Provide a cancellation reason." });
        workflow.Cancel(order, request.Reason, Actor);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Customer"), HttpPost("{number}/return")]
    public async Task<IActionResult> Return(string number, NewReturnRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        if (order.UserId != User.UserId()) return NotFound();
        if (order.Status is not (OrderStatus.Delivered or OrderStatus.ReturnRequest or OrderStatus.ReturnReceived or OrderStatus.Refunded) || !order.DeliveredUtc.HasValue || order.DeliveredUtc < DateTime.UtcNow.AddDays(-14))
            return BadRequest(new { message = "Returns are accepted within 14 days after delivery." });
        var item = order.Items.FirstOrDefault(i => i.Id == request.OrderItemId);
        if (item is null || request.Quantity < 1 || request.Quantity + order.Returns.Where(r => r.OrderItemId == item.Id).Sum(r => r.Quantity) > item.Quantity || string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Length > 300)
            return BadRequest(new { message = "Select an eligible quantity and reason." });
        if (item.ProductName.Contains("earring", StringComparison.OrdinalIgnoreCase) || item.ProductName.Contains("pierced", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Pierced jewellery cannot be returned." });
        order.Returns.Add(new ReturnRequest { OrderItemId = item.Id, Quantity = request.Quantity, Reason = request.Reason });
        workflow.Record(order, OrderStatus.ReturnRequest, "Customer requested a return.", Actor);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Warehouse"), HttpPost("{number}/returns/{returnId:int}/receive")]
    public async Task<IActionResult> ReceiveReturn(string number, int returnId, ProcessReturnRequest request)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        var entry = order.Returns.FirstOrDefault(r => r.Id == returnId && r.Status == "Requested");
        var item = entry is null ? null : order.Items.FirstOrDefault(i => i.Id == entry.OrderItemId);
        if (entry is null || item is null) return NotFound(new { message = "Return request not found." });
        if (request.Condition is not ("Resellable" or "Damaged" or "Worn") ||
            (item.IsSale ? request.RefundMethod is not ("Store credit" or "Exchange") : request.RefundMethod != "Original payment"))
            return BadRequest(new { message = "Choose a valid condition and refund method for the item." });
        if (request.RefundDelivery && !(entry.Reason.Contains("fault", StringComparison.OrdinalIgnoreCase) || entry.Reason.Contains("incorrect", StringComparison.OrdinalIgnoreCase)))
            return BadRequest(new { message = "Delivery is refundable only for a faulty or incorrect item." });
        if (request.Condition == "Resellable")
        {
            item.ProductVariant!.StockOnHand += entry.Quantity;
            workflow.Movement(order, item, StockMovementType.ReturnReceived, entry.Quantity, "Resellable return received", Actor);
        }
        var subtotal = order.Items.Sum(i => i.UnitPrice * i.Quantity);
        entry.RefundAmount = pricing.Round(item.UnitPrice * entry.Quantity * (subtotal > 0 ? order.GoodsTotal / subtotal : 1)) +
            (request.RefundDelivery && !order.Returns.Any(r => r.Id != entry.Id && r.RefundAmount > 0) ? order.DeliveryCharge : 0);
        entry.Condition = request.Condition; entry.RefundMethod = request.RefundMethod; entry.Status = "Received";
        workflow.Record(order, OrderStatus.ReturnReceived, "Returned item received and condition recorded.", Actor);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    [Authorize(Policy = "Warehouse"), HttpPost("{number}/returns/{returnId:int}/refund")]
    public async Task<IActionResult> Refund(string number, int returnId)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await RequireOrder(number);
        var entry = order.Returns.FirstOrDefault(r => r.Id == returnId && r.Status == "Received");
        if (entry is null) return BadRequest(new { message = "Receive the returned item before refunding it." });
        entry.Status = "Refunded";
        if (order.Returns.All(r => r.Status == "Refunded"))
        {
            order.PaymentState = order.Returns.Sum(r => r.RefundAmount) >= order.GrandTotal ? "Refunded" : "Partially refunded";
            workflow.Record(order, OrderStatus.Refunded, "Return refund recorded.", Actor);
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(OrderWorkflow.Project(order));
    }

    private async Task<Order> RequireOrder(string number) => await workflow.FindAsync(number) ?? throw new ApiProblemException("Order not found.", 404);
}

using MetroShoes.Api.Data;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Services;

public sealed class OrderWorkflow(MetroShoesDbContext db)
{
    public IQueryable<Order> Query => db.Orders.Include(o => o.User)
        .Include(o => o.Items).ThenInclude(i => i.ProductVariant).ThenInclude(v => v!.Product).ThenInclude(p => p!.Category)
        .Include(o => o.StatusHistory).Include(o => o.ContactAttempts).Include(o => o.Returns).AsSplitQuery();

    public Task<Order?> FindAsync(string number) => Query.FirstOrDefaultAsync(o => o.OrderNumber == number);
    public static DateTime ConfirmationDeadline(Order o) => o.CreatedUtc.AddHours(o.PaymentMethod == "Bank transfer" ? 48 : 24);

    public void Notify(Order order, string subject, string message)
    {
        foreach (var channel in new[] { "Email", "SMS" })
            db.CustomerNotifications.Add(new CustomerNotification { UserId = order.UserId, Subject = subject, Message = $"{order.OrderNumber}: {message}", Channel = channel });
    }

    public void Record(Order order, OrderStatus next, string note, string actor)
    {
        order.Status = next;
        order.StatusHistory.Add(new OrderStatusHistory { Status = next, Note = note, UpdatedBy = actor });
        Notify(order, "Order status updated", note);
    }

    public void Movement(Order order, OrderItem line, StockMovementType type, int quantity, string reason, string actor)
    {
        db.StockMovements.Add(new StockMovement { ProductVariantId = line.ProductVariantId, Type = type, Quantity = quantity,
            Reason = reason, RelatedOrderNumber = order.OrderNumber, PerformedBy = actor });
    }

    public void Confirm(Order order, string actor)
    {
        if (order.Status != OrderStatus.AwaitingConfirmation) throw new ApiProblemException("Only an awaiting order can be confirmed.");
        if (order.PaymentMethod == "Bank transfer" && order.PaymentState != "Paid") throw new ApiProblemException("Record the bank payment before confirming.");
        foreach (var line in order.Items)
        {
            var v = line.ProductVariant ?? throw new ApiProblemException("A product variant no longer exists.");
            if (v.StockReserved < line.Quantity || v.StockOnHand < line.Quantity)
                throw new ApiProblemException("Reserved stock is inconsistent. Check inventory before confirming.");
            v.StockReserved -= line.Quantity;
            v.StockOnHand -= line.Quantity;
            Movement(order, line, StockMovementType.OrderConfirmed, -line.Quantity, "Confirmed order; reserved stock deducted", actor);
        }
        Record(order, OrderStatus.Confirmed, "Order confirmed by customer contact.", actor);
    }

    public void Cancel(Order order, string reason, string actor, bool returnedToSender = false)
    {
        if (returnedToSender ? order.Status != OrderStatus.NotDelivered : order.Status is not (OrderStatus.AwaitingConfirmation or OrderStatus.Confirmed or OrderStatus.PickingPacking))
            throw new ApiProblemException("This order cannot be cancelled at its current stage.");
        foreach (var line in order.Items)
        {
            var variant = line.ProductVariant ?? throw new ApiProblemException("A product variant no longer exists.");
            if (order.Status == OrderStatus.AwaitingConfirmation)
            {
                variant.StockReserved = Math.Max(0, variant.StockReserved - line.Quantity);
                Movement(order, line, StockMovementType.OrderCancelled, line.Quantity, "Reservation released: " + reason, actor);
            }
            else
            {
                variant.StockOnHand += line.Quantity;
                Movement(order, line, StockMovementType.OrderCancelled, line.Quantity, "Stock restored: " + reason, actor);
            }
        }
        if (order.PaymentState == "Paid") order.PaymentState = "Refunded";
        else order.PaymentState = "Cancelled";
        Record(order, returnedToSender ? OrderStatus.ReturnToSender : OrderStatus.Cancelled, reason, actor);
    }

    public void ChangeStage(Order order, OrderStatus next, string note, string actor, string? courier = null, string? tracking = null)
    {
        switch (order.Status, next)
        {
            case (OrderStatus.Confirmed, OrderStatus.PickingPacking):
                Record(order, next, "Picking and packing started.", actor);
                break;
            case (OrderStatus.PickingPacking, OrderStatus.Dispatched):
                if (order.Items.Any(i => i.PickedQuantity != i.Quantity)) throw new ApiProblemException("Every item must be picked before dispatch.");
                if (string.IsNullOrWhiteSpace(courier) || string.IsNullOrWhiteSpace(tracking) || courier.Length > 100 || tracking.Length > 100)
                    throw new ApiProblemException("Enter the courier and tracking number.");
                order.CourierName = courier.Trim();
                order.TrackingNumber = tracking.Trim();
                Record(order, next, $"Dispatched with {order.CourierName}, tracking {order.TrackingNumber}.", actor);
                break;
            case (OrderStatus.Dispatched, OrderStatus.OutForDelivery):
            case (OrderStatus.NotDelivered, OrderStatus.OutForDelivery):
                if (order.DeliveryAttempts >= 3) throw new ApiProblemException("Maximum delivery attempts reached.");
                Record(order, next, "Out for delivery.", actor);
                break;
            case (OrderStatus.OutForDelivery, OrderStatus.NotDelivered):
                if (string.IsNullOrWhiteSpace(note)) throw new ApiProblemException("Enter a failed delivery reason.");
                order.DeliveryAttempts++;
                Record(order, next, note, actor);
                if (order.DeliveryAttempts >= 3) Cancel(order, "Returned to sender after three failed delivery attempts.", actor, true);
                break;
            case (OrderStatus.OutForDelivery, OrderStatus.Delivered):
                order.DeliveredUtc = DateTime.UtcNow;
                if (order.PaymentMethod == "Cash on delivery") order.PaymentState = "Paid";
                Record(order, next, "Delivered successfully.", actor);
                break;
            case (OrderStatus.NotDelivered, OrderStatus.ReturnToSender):
                Cancel(order, string.IsNullOrWhiteSpace(note) ? "Returned to sender." : note, actor, true);
                break;
            default: throw new ApiProblemException("This is not a valid next processing stage.");
        }
    }

    public static object Project(Order o) => new {
        o.Id, o.OrderNumber, status = o.Status.ToString(), o.Currency, o.GoodsTotal, o.DiscountTotal,
        o.DeliveryCharge, o.TaxIncluded, o.GrandTotal, o.PaymentMethod, o.PaymentState, o.DeliveryAddress,
        o.CreatedUtc, o.DeliveredUtc, o.CourierName, o.TrackingNumber, o.DeliveryAttempts, o.ExchangeRate, o.PromoCode,
        confirmationDeadline = ConfirmationDeadline(o),
        customer = o.User is null ? null : new { o.User.Id, o.User.FullName, o.User.Email, o.User.Mobile, o.User.Region },
        items = o.Items.Select(i => new { i.Id, i.ProductVariantId, sku = i.ProductVariant?.Sku, i.ProductName, i.VariantDescription, i.UnitPrice, i.Quantity, i.PickedQuantity, i.IsSale }),
        history = o.StatusHistory.OrderBy(h => h.CreatedUtc).Select(h => new { status = h.Status.ToString(), h.Note, h.UpdatedBy, h.CreatedUtc }),
        contacts = o.ContactAttempts.OrderByDescending(c => c.CreatedUtc).Select(c => new { c.Id, c.Method, c.Outcome, c.Notes, c.StaffName, c.CreatedUtc }),
        returns = o.Returns.Select(r => new { r.Id, r.OrderItemId, r.Quantity, r.Reason, r.Status, r.Condition, r.RefundMethod, r.RefundAmount, r.CreatedUtc })
    };
}

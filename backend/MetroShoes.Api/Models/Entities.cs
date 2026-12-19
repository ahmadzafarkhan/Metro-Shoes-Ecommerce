namespace MetroShoes.Api.Models;

public enum UserRole { Customer = 1, Staff = 2, Admin = 3 }
public enum StaffFunction { OrderHandler = 1, WarehouseDispatch = 2 }
public enum OrderStatus { AwaitingConfirmation, Cancelled, Confirmed, PickingPacking, Dispatched, OutForDelivery, NotDelivered, Delivered, ReturnRequest, ReturnReceived, Refunded, ReturnToSender }
public enum StockMovementType { OrderReserved, OrderConfirmed, OrderCancelled, ReturnReceived, StoreSale, SupplierDelivery, Adjustment }

public class AppUser {
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Mobile { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Region { get; set; } = "Pakistan";
    public UserRole Role { get; set; } = UserRole.Customer;
    public StaffFunction? StaffFunction { get; set; }
    public bool IsActive { get; set; } = true;
    public bool EmailVerified { get; set; } = true;
    public int FailedLoginAttempts { get; set; }
    public DateTime? LockedUntilUtc { get; set; }
    public List<Address> Addresses { get; set; } = [];
    public List<Order> Orders { get; set; } = [];
}
public class Address {
    public int Id { get; set; }
    public int UserId { get; set; }
    public AppUser? User { get; set; }
    public string Label { get; set; } = "Home";
    public string Line1 { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string ProvinceOrPostcode { get; set; } = string.Empty;
    public string Country { get; set; } = "Pakistan";
}
public class Category { public int Id { get; set; } public string Name { get; set; } = string.Empty; public string Slug { get; set; } = string.Empty; public bool IsActive { get; set; } = true; public List<Product> Products { get; set; } = []; }
public class Product {
    public int Id { get; set; }
    public int CategoryId { get; set; }
    public Category? Category { get; set; }
    public string Name { get; set; } = string.Empty;
    public string ProductCode { get; set; } = string.Empty;
    public string SubCategory { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal PricePkr { get; set; }
    public decimal? SalePricePkr { get; set; }
    public string ImageKey { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public bool IsDiscontinued { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public List<ProductVariant> Variants { get; set; } = [];
}
public class ProductVariant {
    public int Id { get; set; }
    public int ProductId { get; set; }
    public Product? Product { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string Size { get; set; } = string.Empty;
    public string Colour { get; set; } = string.Empty;
    public string Material { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public int StockOnHand { get; set; }
    public int StockReserved { get; set; }
    public int AvailableStock => StockOnHand - StockReserved;
}
public class Cart { public int Id { get; set; } public int? UserId { get; set; } public string SessionKey { get; set; } = string.Empty; public string? PromoCode { get; set; } public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow; public decimal? LockedRate { get; set; } public DateTime? RateLockedUntilUtc { get; set; } public List<CartItem> Items { get; set; } = []; }
public class CartItem { public int Id { get; set; } public int CartId { get; set; } public Cart? Cart { get; set; } public int ProductVariantId { get; set; } public ProductVariant? ProductVariant { get; set; } public int Quantity { get; set; } public decimal? LastSeenPricePkr { get; set; } }
public class PromoCode { public int Id { get; set; } public string Code { get; set; } = string.Empty; public decimal PercentOff { get; set; } public decimal? FixedAmountPkr { get; set; } public decimal MinimumSpendPkr { get; set; } public DateTime StartUtc { get; set; } public DateTime EndUtc { get; set; } public int UsageLimit { get; set; } public int PerCustomerLimit { get; set; } = 1; public int TimesUsed { get; set; } public bool IsActive { get; set; } = true; }
public class Order {
    public int Id { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int UserId { get; set; }
    public AppUser? User { get; set; }
    public OrderStatus Status { get; set; } = OrderStatus.AwaitingConfirmation;
    public string Currency { get; set; } = "PKR";
    public decimal ExchangeRate { get; set; } = 375m;
    public decimal GoodsTotal { get; set; }
    public decimal DiscountTotal { get; set; }
    public decimal DeliveryCharge { get; set; }
    public decimal TaxIncluded { get; set; }
    public decimal GrandTotal { get; set; }
    public string PaymentMethod { get; set; } = "Card";
    public string PaymentState { get; set; } = "Pending";
    public string? PaymentToken { get; set; }
    public string? PaymentLast4 { get; set; }
    public string? PromoCode { get; set; }
    public string DeliveryAddress { get; set; } = string.Empty;
    public string? CourierName { get; set; }
    public string? TrackingNumber { get; set; }
    public int DeliveryAttempts { get; set; }
    public DateTime? DeliveredUtc { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public List<OrderItem> Items { get; set; } = [];
    public List<OrderStatusHistory> StatusHistory { get; set; } = [];
    public List<ContactAttempt> ContactAttempts { get; set; } = [];
    public List<ReturnRequest> Returns { get; set; } = [];
}
public class OrderItem { public int Id { get; set; } public int OrderId { get; set; } public Order? Order { get; set; } public int ProductVariantId { get; set; } public ProductVariant? ProductVariant { get; set; } public string ProductName { get; set; } = string.Empty; public string VariantDescription { get; set; } = string.Empty; public decimal UnitPrice { get; set; } public int Quantity { get; set; } public int PickedQuantity { get; set; } public bool IsSale { get; set; } }
public class OrderStatusHistory { public int Id { get; set; } public int OrderId { get; set; } public Order? Order { get; set; } public OrderStatus Status { get; set; } public string Note { get; set; } = string.Empty; public string UpdatedBy { get; set; } = "System"; public DateTime CreatedUtc { get; set; } = DateTime.UtcNow; }
public class StockMovement { public int Id { get; set; } public int ProductVariantId { get; set; } public StockMovementType Type { get; set; } public int Quantity { get; set; } public string Reason { get; set; } = string.Empty; public string? RelatedOrderNumber { get; set; } public string PerformedBy { get; set; } = "System"; public DateTime CreatedUtc { get; set; } = DateTime.UtcNow; }
public class ErrorLog { public int Id { get; set; } public string Message { get; set; } = string.Empty; public string Details { get; set; } = string.Empty; public string Path { get; set; } = string.Empty; public DateTime CreatedUtc { get; set; } = DateTime.UtcNow; }

public class UserSession {
    public int Id { get; set; }
    public int UserId { get; set; }
    public AppUser? User { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresUtc { get; set; }
}
public class AccountToken {
    public int Id { get; set; }
    public int UserId { get; set; }
    public AppUser? User { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public string Purpose { get; set; } = string.Empty;
    public DateTime ExpiresUtc { get; set; }
    public bool Used { get; set; }
}
public class WishlistItem {
    public int Id { get; set; }
    public int UserId { get; set; }
    public int ProductId { get; set; }
    public Product? Product { get; set; }
}
public class ContactAttempt {
    public int Id { get; set; }
    public int OrderId { get; set; }
    public string Method { get; set; } = string.Empty;
    public string Outcome { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string StaffName { get; set; } = string.Empty;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}
public class ReturnRequest {
    public int Id { get; set; }
    public int OrderId { get; set; }
    public Order? Order { get; set; }
    public int OrderItemId { get; set; }
    public OrderItem? OrderItem { get; set; }
    public int Quantity { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "Requested";
    public string? Condition { get; set; }
    public string? RefundMethod { get; set; }
    public decimal RefundAmount { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}
public class CustomerNotification {
    public int Id { get; set; }
    public int UserId { get; set; }
    public string Subject { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Channel { get; set; } = "Email / SMS";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public bool IsRead { get; set; }
}
public class StoreSettings {
    public int Id { get; set; } = 1;
    public decimal ExchangeRate { get; set; } = 375m;
    public DateTime RateUpdatedUtc { get; set; } = DateTime.UtcNow;
    public decimal ConversionMargin { get; set; } = 2m;
    public decimal PakistanTax { get; set; } = 18m;
    public decimal UkTax { get; set; } = 20m;
    public decimal PkrMinimum { get; set; } = 1500m;
    public decimal PkrMaximum { get; set; } = 500000m;
    public decimal GbpMinimum { get; set; } = 10m;
    public decimal GbpMaximum { get; set; } = 2000m;
    public decimal DiscountCap { get; set; } = 30m;
    public decimal BundlePercent { get; set; } = 10m;
    public decimal SilverThreshold { get; set; } = 50000m;
    public decimal GoldThreshold { get; set; } = 150000m;
    public decimal SilverPercent { get; set; } = 5m;
    public decimal GoldPercent { get; set; } = 10m;
    public int LowStockThreshold { get; set; } = 5;
}

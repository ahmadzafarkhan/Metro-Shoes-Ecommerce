using MetroShoes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Data;
public class MetroShoesDbContext(DbContextOptions<MetroShoesDbContext> options) : DbContext(options) {
    public DbSet<AppUser> Users => Set<AppUser>(); public DbSet<Address> Addresses => Set<Address>(); public DbSet<Category> Categories => Set<Category>(); public DbSet<Product> Products => Set<Product>(); public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>(); public DbSet<Cart> Carts => Set<Cart>(); public DbSet<CartItem> CartItems => Set<CartItem>(); public DbSet<PromoCode> PromoCodes => Set<PromoCode>(); public DbSet<Order> Orders => Set<Order>(); public DbSet<OrderItem> OrderItems => Set<OrderItem>(); public DbSet<OrderStatusHistory> OrderStatusHistories => Set<OrderStatusHistory>(); public DbSet<StockMovement> StockMovements => Set<StockMovement>(); public DbSet<ErrorLog> ErrorLogs => Set<ErrorLog>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<AccountToken> AccountTokens => Set<AccountToken>();
    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();
    public DbSet<ContactAttempt> ContactAttempts => Set<ContactAttempt>();
    public DbSet<ReturnRequest> ReturnRequests => Set<ReturnRequest>();
    public DbSet<CustomerNotification> CustomerNotifications => Set<CustomerNotification>();
    public DbSet<StoreSettings> StoreSettings => Set<StoreSettings>();
    protected override void OnModelCreating(ModelBuilder b) {
        b.Entity<AppUser>().HasIndex(x => x.Email).IsUnique(); b.Entity<Category>().HasIndex(x => x.Slug).IsUnique(); b.Entity<Product>().HasIndex(x => x.ProductCode).IsUnique(); b.Entity<ProductVariant>().HasIndex(x => x.Sku).IsUnique(); b.Entity<PromoCode>().HasIndex(x => x.Code).IsUnique(); b.Entity<Order>().HasIndex(x => x.OrderNumber).IsUnique();
        b.Entity<Product>().Property(x => x.PricePkr).HasPrecision(18,2); b.Entity<Product>().Property(x => x.SalePricePkr).HasPrecision(18,2); b.Entity<Order>().Property(x => x.GoodsTotal).HasPrecision(18,2); b.Entity<Order>().Property(x => x.DiscountTotal).HasPrecision(18,2); b.Entity<Order>().Property(x => x.DeliveryCharge).HasPrecision(18,2); b.Entity<Order>().Property(x => x.TaxIncluded).HasPrecision(18,2); b.Entity<Order>().Property(x => x.GrandTotal).HasPrecision(18,2); b.Entity<Order>().Property(x => x.ExchangeRate).HasPrecision(18,2); b.Entity<OrderItem>().Property(x => x.UnitPrice).HasPrecision(18,2); b.Entity<PromoCode>().Property(x => x.PercentOff).HasPrecision(5,2); b.Entity<PromoCode>().Property(x => x.MinimumSpendPkr).HasPrecision(18,2);
        b.Entity<ProductVariant>().Ignore(x => x.AvailableStock);
        b.Entity<UserSession>().HasIndex(x => x.TokenHash).IsUnique();
        b.Entity<AccountToken>().HasIndex(x => x.TokenHash).IsUnique();
        b.Entity<WishlistItem>().HasIndex(x => new { x.UserId, x.ProductId }).IsUnique();
        b.Entity<Cart>().HasIndex(x => x.SessionKey).IsUnique();
        b.Entity<Cart>().Property(x => x.LockedRate).HasPrecision(18, 6);
        b.Entity<CartItem>().Property(x => x.LastSeenPricePkr).HasPrecision(18, 2);
        b.Entity<PromoCode>().Property(x => x.FixedAmountPkr).HasPrecision(18, 2);
        b.Entity<ReturnRequest>().Property(x => x.RefundAmount).HasPrecision(18, 2);
        b.Entity<ReturnRequest>().HasOne(x => x.OrderItem).WithMany().HasForeignKey(x => x.OrderItemId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<StoreSettings>().Property(x => x.Id).ValueGeneratedNever();
        foreach (var property in b.Entity<StoreSettings>().Metadata.GetProperties().Where(p => p.ClrType == typeof(decimal)))
            property.SetPrecision(18);
        foreach (var property in b.Entity<StoreSettings>().Metadata.GetProperties().Where(p => p.ClrType == typeof(decimal)))
            property.SetScale(6);
    }
}

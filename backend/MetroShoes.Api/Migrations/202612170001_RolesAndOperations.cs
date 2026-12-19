using MetroShoes.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace MetroShoes.Api.Migrations;

[DbContext(typeof(MetroShoesDbContext))]
[Migration("202612170001_RolesAndOperations")]
public sealed class RolesAndOperations : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        var sql = """
ALTER TABLE Users ADD StaffFunction int NULL, IsActive bit NOT NULL DEFAULT 1;
GO
UPDATE Users SET StaffFunction=CASE Role WHEN 1 THEN 1 WHEN 2 THEN 2 ELSE NULL END,
Role=CASE Role WHEN 0 THEN 1 WHEN 1 THEN 2 WHEN 2 THEN 2 ELSE 3 END;
ALTER TABLE Users ADD CONSTRAINT CK_Users_Role CHECK (Role IN (1,2,3));
ALTER TABLE Users ADD CONSTRAINT CK_Users_StaffFunction CHECK ((Role=2 AND StaffFunction IN (1,2) AND StaffFunction IS NOT NULL) OR (Role<>2 AND StaffFunction IS NULL));
ALTER TABLE Products ADD IsDiscontinued bit NOT NULL DEFAULT 0, CreatedUtc datetime2 NOT NULL DEFAULT SYSUTCDATETIME();
ALTER TABLE ProductVariants ADD Material nvarchar(80) NOT NULL DEFAULT '', IsActive bit NOT NULL DEFAULT 1;
ALTER TABLE Carts ADD UpdatedUtc datetime2 NOT NULL DEFAULT SYSUTCDATETIME(), LockedRate decimal(18,6) NULL, RateLockedUntilUtc datetime2 NULL;
ALTER TABLE PromoCodes ADD FixedAmountPkr decimal(18,2) NULL, PerCustomerLimit int NOT NULL DEFAULT 1;
ALTER TABLE Orders ADD PaymentState nvarchar(40) NOT NULL DEFAULT 'Pending', PaymentToken nvarchar(100) NULL, PaymentLast4 nvarchar(4) NULL, PromoCode nvarchar(40) NULL,
CourierName nvarchar(100) NULL, TrackingNumber nvarchar(100) NULL, DeliveryAttempts int NOT NULL DEFAULT 0, DeliveredUtc datetime2 NULL;
ALTER TABLE OrderItems ADD PickedQuantity int NOT NULL DEFAULT 0, IsSale bit NOT NULL DEFAULT 0;
GO
UPDATE oi SET IsSale=1 FROM OrderItems oi JOIN ProductVariants v ON oi.ProductVariantId=v.Id JOIN Products p ON p.Id=v.ProductId WHERE p.SalePricePkr IS NOT NULL;
UPDATE Orders SET PaymentState='Paid' WHERE PaymentMethod='Card' AND Status<>1;
UPDATE Orders SET PaymentState='Refunded' WHERE PaymentMethod='Card' AND Status=1;
UPDATE Orders SET CourierName='Demo courier', TrackingNumber=CONCAT('DEMO-',Id) WHERE Status IN (4,5,6,7) AND TrackingNumber IS NULL;
UPDATE OrderItems SET PickedQuantity=Quantity WHERE OrderId IN (SELECT Id FROM Orders WHERE Status IN (4,5,6,7));
UPDATE Orders SET DeliveredUtc=CreatedUtc WHERE Status=7 AND DeliveredUtc IS NULL;

CREATE TABLE UserSessions (Id int IDENTITY PRIMARY KEY, UserId int NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, TokenHash nvarchar(64) NOT NULL UNIQUE, ExpiresUtc datetime2 NOT NULL);
CREATE TABLE AccountTokens (Id int IDENTITY PRIMARY KEY, UserId int NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, TokenHash nvarchar(64) NOT NULL UNIQUE, Purpose nvarchar(30) NOT NULL, ExpiresUtc datetime2 NOT NULL, Used bit NOT NULL);
CREATE TABLE WishlistItems (Id int IDENTITY PRIMARY KEY, UserId int NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, ProductId int NOT NULL REFERENCES Products(Id), CONSTRAINT UQ_Wishlist UNIQUE(UserId,ProductId));
CREATE TABLE ContactAttempts (Id int IDENTITY PRIMARY KEY, OrderId int NOT NULL REFERENCES Orders(Id) ON DELETE CASCADE, Method nvarchar(40) NOT NULL, Outcome nvarchar(50) NOT NULL, Notes nvarchar(1000) NOT NULL, StaffName nvarchar(120) NOT NULL, CreatedUtc datetime2 NOT NULL);
CREATE TABLE ReturnRequests (Id int IDENTITY PRIMARY KEY, OrderId int NOT NULL REFERENCES Orders(Id), OrderItemId int NOT NULL REFERENCES OrderItems(Id), Quantity int NOT NULL, Reason nvarchar(300) NOT NULL, Status nvarchar(30) NOT NULL, Condition nvarchar(80) NULL, RefundMethod nvarchar(60) NULL, RefundAmount decimal(18,2) NOT NULL, CreatedUtc datetime2 NOT NULL);
CREATE TABLE CustomerNotifications (Id int IDENTITY PRIMARY KEY, UserId int NOT NULL REFERENCES Users(Id) ON DELETE CASCADE, Subject nvarchar(160) NOT NULL, Message nvarchar(2000) NOT NULL, Channel nvarchar(30) NOT NULL, CreatedUtc datetime2 NOT NULL, IsRead bit NOT NULL);
CREATE TABLE StoreSettings (Id int PRIMARY KEY, ExchangeRate decimal(18,6) NOT NULL, RateUpdatedUtc datetime2 NOT NULL, ConversionMargin decimal(18,6) NOT NULL, PakistanTax decimal(18,6) NOT NULL, UkTax decimal(18,6) NOT NULL, PkrMinimum decimal(18,6) NOT NULL, PkrMaximum decimal(18,6) NOT NULL, GbpMinimum decimal(18,6) NOT NULL, GbpMaximum decimal(18,6) NOT NULL, DiscountCap decimal(18,6) NOT NULL, BundlePercent decimal(18,6) NOT NULL, SilverThreshold decimal(18,6) NOT NULL, GoldThreshold decimal(18,6) NOT NULL, SilverPercent decimal(18,6) NOT NULL, GoldPercent decimal(18,6) NOT NULL, LowStockThreshold int NOT NULL);
GO
INSERT INTO StoreSettings VALUES(1,375,SYSUTCDATETIME(),2,18,20,1500,500000,10,2000,30,10,50000,150000,5,10,5);
IF NOT EXISTS (SELECT 1 FROM Users WHERE Email='handler@metroshoes.test')
INSERT INTO Users (FullName,Email,Mobile,PasswordHash,Region,Role,StaffFunction,EmailVerified,FailedLoginAttempts,IsActive) VALUES ('Order Handler','handler@metroshoes.test','+923001112233','008C70392E3ABFBD0FA47BBC2ED96AA99BD49E159727FCBA0F2E6ABEB3A9D601','Pakistan',2,1,1,0,1);
IF NOT EXISTS (SELECT 1 FROM Users WHERE Email='warehouse@metroshoes.test')
INSERT INTO Users (FullName,Email,Mobile,PasswordHash,Region,Role,StaffFunction,EmailVerified,FailedLoginAttempts,IsActive) VALUES ('Warehouse and Dispatch','warehouse@metroshoes.test','+923001112234','008C70392E3ABFBD0FA47BBC2ED96AA99BD49E159727FCBA0F2E6ABEB3A9D601','Pakistan',2,2,1,0,1);
""";
        foreach (var batch in sql.Replace("\r\n", "\n").Split("\nGO\n", StringSplitOptions.RemoveEmptyEntries))
            migrationBuilder.Sql(batch);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        throw new NotSupportedException("This data-preserving role and operations migration cannot be safely reversed automatically.");
    }
}

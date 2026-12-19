using MetroShoes.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace MetroShoes.Api.Migrations;

[DbContext(typeof(MetroShoesDbContext))]
[Migration("202612170002_CartPriceTracking")]
public sealed class CartPriceTracking : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<decimal>(name: "LastSeenPricePkr", table: "CartItems", type: "decimal(18,2)", nullable: true);
        migrationBuilder.Sql("UPDATE ci SET LastSeenPricePkr = COALESCE(p.SalePricePkr,p.PricePkr) FROM CartItems ci JOIN ProductVariants v ON v.Id=ci.ProductVariantId JOIN Products p ON p.Id=v.ProductId");
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropColumn("LastSeenPricePkr", "CartItems");
}

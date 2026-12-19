using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;
[ApiController, Route("api/products")]
public class ProductsController(MetroShoesDbContext db) : ControllerBase {
    [HttpGet] public async Task<IActionResult> List([FromQuery] string? category, [FromQuery] string? search, [FromQuery] bool inStockOnly=false,
        string? subCategory = null, string? colour = null, string? size = null, decimal? minPrice = null, decimal? maxPrice = null, string? sort = null, bool sale = false) {
        var query=db.Products.Include(x=>x.Category).Include(x=>x.Variants).Where(x=>x.IsActive && !x.IsDiscontinued && x.Category!.IsActive).AsQueryable();
        if(!string.IsNullOrWhiteSpace(category)) query=query.Where(x=>x.Category!.Slug==category);
        if(!string.IsNullOrWhiteSpace(search)) query=query.Where(x=>x.Name.Contains(search)||x.SubCategory.Contains(search));
        if(!string.IsNullOrWhiteSpace(subCategory))query=query.Where(x=>x.SubCategory==subCategory);
        if(!string.IsNullOrWhiteSpace(colour)||!string.IsNullOrWhiteSpace(size)||inStockOnly)
            query=query.Where(x=>x.Variants.Any(v=>v.IsActive && (colour==null||colour==""||v.Colour==colour) && (size==null||size==""||v.Size==size) && (!inStockOnly||v.StockOnHand>v.StockReserved)));
        if(minPrice.HasValue)query=query.Where(x=>(x.SalePricePkr??x.PricePkr)>=minPrice);
        if(maxPrice.HasValue)query=query.Where(x=>(x.SalePricePkr??x.PricePkr)<=maxPrice);
        if(sale)query=query.Where(x=>x.SalePricePkr.HasValue);
        var products=await query.ToListAsync();
        IEnumerable<Product> ordered=sort switch {
            "price-asc"=>products.OrderBy(x=>x.SalePricePkr??x.PricePkr),
            "price-desc"=>products.OrderByDescending(x=>x.SalePricePkr??x.PricePkr),
            _=>products.OrderByDescending(x=>x.CreatedUtc).ThenBy(x=>x.Name)
        };
        if(sort=="best-selling"){
            var sold=await db.OrderItems.Where(i=>i.Order!.Status==OrderStatus.Delivered).GroupBy(i=>i.ProductVariant!.ProductId).Select(g=>new{Id=g.Key,Quantity=g.Sum(i=>i.Quantity)}).ToDictionaryAsync(x=>x.Id,x=>x.Quantity);
            ordered=products.OrderByDescending(x=>sold.GetValueOrDefault(x.Id));
        }
        return Ok(ordered.OrderByDescending(x=>x.Variants.Any(v=>v.IsActive&&v.AvailableStock>0)).Select(Project));
    }
    [HttpGet("{id:int}")] public async Task<IActionResult> Get(int id) { var product=await db.Products.Include(x=>x.Category).Include(x=>x.Variants).FirstOrDefaultAsync(x=>x.Id==id&&x.IsActive&&!x.IsDiscontinued&&x.Category!.IsActive); return product is null?NotFound():Ok(Project(product)); }
    [HttpGet("categories")] public async Task<IActionResult> Categories() => Ok(await db.Categories.Where(x=>x.IsActive).Select(x=>new {x.Id,x.Name,x.Slug}).ToListAsync());
    [HttpGet("settings")] public async Task<IActionResult> Settings() { var s=await db.StoreSettings.SingleAsync(x=>x.Id==1);return Ok(new {s.ExchangeRate,s.RateUpdatedUtc,s.ConversionMargin,s.PakistanTax,s.UkTax,gbpCheckoutAvailable=s.RateUpdatedUtc>=DateTime.UtcNow.AddHours(-72)}); }
    public static object Project(Product x)=>new {x.Id,x.Name,x.ProductCode,x.SubCategory,x.Description,x.PricePkr,x.SalePricePkr,x.ImageKey,category=x.Category!.Name,categorySlug=x.Category.Slug,variants=x.Variants.Where(v=>v.IsActive).Select(v=>new {v.Id,v.Sku,v.Size,v.Colour,v.Material,availableStock=Math.Max(0,v.AvailableStock)})};
}

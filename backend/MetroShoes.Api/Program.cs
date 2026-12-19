using MetroShoes.Api.Data;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using MetroShoes.Api.Models;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers().AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new UtcDateTimeConverter()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddDbContext<MetroShoesDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("MetroShoesDatabase")));
builder.Services.AddScoped<PricingService>();
builder.Services.AddScoped<IPasswordHasher<AppUser>, PasswordHasher<AppUser>>();
builder.Services.AddScoped<CartService>();
builder.Services.AddScoped<OrderWorkflow>();
builder.Services.AddAuthentication("MetroSession").AddScheme<AuthenticationSchemeOptions, SessionAuthentication>("MetroSession", _ => { });
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("Customer", p => p.RequireRole("Customer"));
    options.AddPolicy("BackOffice", p => p.RequireRole("Staff", "Admin"));
    options.AddPolicy("Admin", p => p.RequireRole("Admin"));
    options.AddPolicy("OrderHandler", p => p.RequireAssertion(c => c.User.IsOperator(StaffFunction.OrderHandler)));
    options.AddPolicy("Warehouse", p => p.RequireAssertion(c => c.User.IsOperator(StaffFunction.WarehouseDispatch)));
});
builder.Services.AddHttpClient<ExchangeRateService>();
builder.Services.AddHostedService<OperationsWorker>();
builder.Services.AddCors(options => options.AddPolicy("frontend", policy =>
    policy.WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [])
        .AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();
app.UseMiddleware<ApiExceptionMiddleware>();
app.UseHttpsRedirection();
app.UseCors("frontend");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));
app.Run();

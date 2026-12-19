using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using MetroShoes.Api.Data;
using MetroShoes.Api.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace MetroShoes.Api.Infrastructure;

public sealed class SessionAuthentication(
    IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
    UrlEncoder encoder, MetroShoesDbContext db) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return AuthenticateResult.NoResult();
        var token = header[7..].Trim();
        if (token.Length is < 32 or > 128) return AuthenticateResult.Fail("Invalid session.");
        var hash = TokenHash(token);
        var session = await db.UserSessions.AsNoTracking().Include(x => x.User)
            .FirstOrDefaultAsync(x => x.TokenHash == hash && x.ExpiresUtc > DateTime.UtcNow && x.User!.IsActive);
        if (session?.User is not AppUser user) return AuthenticateResult.Fail("Session expired.");
        var claims = new List<Claim> {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Role, user.Role.ToString())
        };
        if (user.StaffFunction is StaffFunction function) claims.Add(new("staff_function", function.ToString()));
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme.Name)), Scheme.Name));
    }

    public static string NewToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    public static string TokenHash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
}

public static class IdentityExtensions
{
    public static int UserId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
    public static bool IsOperator(this ClaimsPrincipal user, StaffFunction function) =>
        user.IsInRole(nameof(UserRole.Admin)) ||
        (user.IsInRole(nameof(UserRole.Staff)) && user.FindFirstValue("staff_function") == function.ToString());
}

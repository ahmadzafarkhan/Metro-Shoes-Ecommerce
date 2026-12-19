using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;
using MetroShoes.Api.Data;
using MetroShoes.Api.DTOs;
using MetroShoes.Api.Infrastructure;
using MetroShoes.Api.Models;
using MetroShoes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MetroShoes.Api.Controllers;

[ApiController, Route("api/auth")]
public sealed class AuthController(MetroShoesDbContext db, IPasswordHasher<AppUser> passwordHasher, CartService carts, IWebHostEnvironment environment) : ControllerBase
{
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (!new EmailAddressAttribute().IsValid(email) || email.Length > 256 || string.IsNullOrWhiteSpace(request.FullName) || request.FullName.Length > 120)
            return BadRequest(new { message = "Enter a valid name and email address." });
        if (!ValidPassword(request.Password)) return BadRequest(new { message = "Use 8 or more characters, uppercase, lowercase and a number." });
        if (!ValidMobile(request.Region, request.Mobile)) return BadRequest(new { message = "Enter a valid +923 or +447 mobile number for the selected region." });
        if (await db.Users.AnyAsync(u => u.Email == email)) return Conflict(new { message = "An account with this email already exists." });
        var user = new AppUser { FullName = request.FullName.Trim(), Email = email, Mobile = request.Mobile, Region = request.Region, Role = UserRole.Customer, EmailVerified = false };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var verification = await CreateAccountToken(user, "VerifyEmail", TimeSpan.FromHours(24));
        db.CustomerNotifications.Add(new CustomerNotification { UserId = user.Id, Subject = "Verify your email", Message = "Use the verification link provided by Metro Shoes to activate checkout.", Channel = "Email" });
        await db.SaveChangesAsync();
        return Ok(await CreateSession(user, request.CartKey, environment.IsDevelopment() ? verification : null));
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(x => x.Email == email);
        if (user is null || !user.IsActive || user.LockedUntilUtc > DateTime.UtcNow)
            return Unauthorized(new { message = "Invalid credentials or account temporarily locked." });
        if (user.LockedUntilUtc.HasValue) { user.LockedUntilUtc = null; user.FailedLoginAttempts = 0; }
        var legacy = user.PasswordHash.Length == 64 && user.PasswordHash.All(Uri.IsHexDigit);
        var result = legacy
            ? (user.PasswordHash == SessionAuthentication.TokenHash(request.Password) ? PasswordVerificationResult.SuccessRehashNeeded : PasswordVerificationResult.Failed)
            : passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (result == PasswordVerificationResult.Failed)
        {
            user.FailedLoginAttempts++;
            if (user.FailedLoginAttempts >= 5) user.LockedUntilUtc = DateTime.UtcNow.AddMinutes(15);
            await db.SaveChangesAsync();
            return Unauthorized(new { message = "Invalid email or password." });
        }
        if (result == PasswordVerificationResult.SuccessRehashNeeded) user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        user.FailedLoginAttempts = 0;
        user.LockedUntilUtc = null;
        await db.SaveChangesAsync();
        return Ok(await CreateSession(user, request.CartKey));
    }

    [Authorize, HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var user = await db.Users.FindAsync(User.UserId());
        return user is null ? Unauthorized() : Ok(Profile(user));
    }

    [Authorize, HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        var header = Request.Headers.Authorization.ToString();
        var tokenHash = SessionAuthentication.TokenHash(header[7..].Trim());
        await db.UserSessions.Where(s => s.TokenHash == tokenHash).ExecuteDeleteAsync();
        return Ok(new { message = "Signed out." });
    }

    [HttpPost("password-reset")]
    public async Task<IActionResult> PasswordReset(PasswordResetRequest request)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == request.Email.Trim().ToLowerInvariant() && u.IsActive);
        string? token = null;
        if (user is not null)
        {
            token = await CreateAccountToken(user, "PasswordReset", TimeSpan.FromMinutes(30));
            db.CustomerNotifications.Add(new CustomerNotification { UserId = user.Id, Subject = "Password reset requested", Message = "Your password reset link expires in 30 minutes.", Channel = "Email" });
            await db.SaveChangesAsync();
        }
        return Ok(new { message = "If an account exists, a reset link has been issued. It expires in 30 minutes.", developmentToken = environment.IsDevelopment() ? token : null });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
    {
        if (!ValidPassword(request.Password)) return BadRequest(new { message = "Use 8 or more characters, uppercase, lowercase and a number." });
        var token = await FindToken(request.Token, "PasswordReset");
        if (token?.User is null) return BadRequest(new { message = "This password reset link is invalid or expired." });
        token.Used = true;
        token.User.PasswordHash = passwordHasher.HashPassword(token.User, request.Password);
        token.User.FailedLoginAttempts = 0;
        token.User.LockedUntilUtc = null;
        await db.UserSessions.Where(s => s.UserId == token.UserId).ExecuteDeleteAsync();
        await db.SaveChangesAsync();
        return Ok(new { message = "Password updated. Please sign in." });
    }

    [HttpPost("verify-email")]
    public async Task<IActionResult> VerifyEmail(VerifyEmailRequest request)
    {
        var token = await FindToken(request.Token, "VerifyEmail");
        if (token?.User is null) return BadRequest(new { message = "This verification link is invalid or expired." });
        token.Used = true;
        token.User.EmailVerified = true;
        await db.SaveChangesAsync();
        return Ok(new { message = "Email verified. You can now check out." });
    }

    [Authorize(Policy = "Customer"), HttpPost("resend-verification")]
    public async Task<IActionResult> Resend()
    {
        var user = await db.Users.FindAsync(User.UserId());
        if (user is null) return Unauthorized();
        if (user.EmailVerified) return Ok(new { message = "Your email is already verified." });
        var token = await CreateAccountToken(user, "VerifyEmail", TimeSpan.FromHours(24));
        return Ok(new { message = "Verification link created.", developmentToken = environment.IsDevelopment() ? token : null });
    }

    public static bool ValidPassword(string password) => password.Length <= 128 && Regex.IsMatch(password, @"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$");
    public static bool ValidMobile(string region, string mobile) => region switch {
        "Pakistan" => Regex.IsMatch(mobile, @"^\+923\d{9}$"),
        "United Kingdom" => Regex.IsMatch(mobile, @"^\+447\d{9}$"),
        _ => false
    };
    public static object Profile(AppUser user) => new { user.Id, user.FullName, user.Email, user.Mobile, user.Region, role = (int)user.Role, roleName = user.Role.ToString(), staffFunction = user.StaffFunction?.ToString(), user.EmailVerified };

    private async Task<object> CreateSession(AppUser user, string? cartKey, string? verificationToken = null)
    {
        var token = SessionAuthentication.NewToken();
        db.UserSessions.Add(new UserSession { UserId = user.Id, TokenHash = SessionAuthentication.TokenHash(token), ExpiresUtc = DateTime.UtcNow.AddHours(12) });
        await db.SaveChangesAsync();
        var mergedKey = user.Role == UserRole.Customer ? await carts.MergeAsync(user.Id, cartKey) : null;
        return new { user.Id, user.FullName, user.Email, user.Mobile, user.Region, role = (int)user.Role,
            roleName = user.Role.ToString(), staffFunction = user.StaffFunction?.ToString(), user.EmailVerified, token, cartKey = mergedKey, developmentToken = verificationToken };
    }

    private async Task<string> CreateAccountToken(AppUser user, string purpose, TimeSpan ttl)
    {
        var token = SessionAuthentication.NewToken();
        await db.AccountTokens.Where(t => t.UserId == user.Id && t.Purpose == purpose && !t.Used).ExecuteUpdateAsync(s => s.SetProperty(t => t.Used, true));
        db.AccountTokens.Add(new AccountToken { UserId = user.Id, TokenHash = SessionAuthentication.TokenHash(token), Purpose = purpose, ExpiresUtc = DateTime.UtcNow.Add(ttl) });
        await db.SaveChangesAsync();
        return token;
    }
    private Task<AccountToken?> FindToken(string value, string purpose) => db.AccountTokens.Include(t => t.User)
        .FirstOrDefaultAsync(t => t.TokenHash == SessionAuthentication.TokenHash(value) && t.Purpose == purpose && !t.Used && t.ExpiresUtc > DateTime.UtcNow);
}

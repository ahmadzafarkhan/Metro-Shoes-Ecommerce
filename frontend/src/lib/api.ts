import { session } from "./session";
import type { AccountData, Address, AdminUser, Cart, Category, Diagnostic, InventoryData, Order, Product, Promo, PublicSettings, Report, Settings, StaffData, StockMovement, User } from "./types";
const API = "/api";
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = session.user()?.token;
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(API + path, { ...options, headers }); }
  catch { throw new Error("Metro Shoes service is unavailable. Check that the API is running."); }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token && path !== "/auth/login") session.clear();
    throw new Error(body?.message || body?.title || (response.status === 403 ? "You do not have permission for this action." : `Request failed (${response.status}).`));
  }
  return body as T;
}
const json = (method: string, data?: unknown): RequestInit => ({ method, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) });
const orderPath = (n: string) => "/orders/" + encodeURIComponent(n);
export const api = {
  products: (q = "") => request<Product[]>("/products" + q),
  product: (id: string) => request<Product>(`/products/${id}`),
  categories: () => request<Category[]>("/products/categories"),
  settings: () => request<PublicSettings>("/products/settings"),
  cart: (key: string, c: string) => request<Cart>(`/cart/${key}?currency=${c}`),
  cartCount: (key: string) => request<{count:number}>(`/cart/${key}/count`),
  addCart: (key: string, variantId: number, quantity: number, c: string) => request<Cart>(`/cart/${key}/items?currency=${c}`, json("POST", { variantId, quantity })),
  updateCart: (key: string, variantId: number, quantity: number, c: string) => request<Cart>(`/cart/${key}/items/${variantId}?currency=${c}`, json("PATCH", { variantId, quantity })),
  removeCart: (key: string, id: number, c: string) => request<Cart>(`/cart/${key}/items/${id}?currency=${c}`, json("DELETE")),
  promo: (key: string, code: string, c: string) => request<Cart>(`/cart/${key}/promo?currency=${c}`, json("POST", { code })),
  lockRate: (key: string, c: string) => request<Cart>(`/cart/${key}/lock-rate?currency=${c}`, json("POST")),
  login: (email: string, password: string) => request<User>("/auth/login", json("POST", { email, password, cartKey: session.cartKey() })),
  register: (data: object) => request<User>("/auth/register", json("POST", { ...data, cartKey: session.cartKey() })),
  me: () => request<User>("/auth/me"),
  logout: () => request<{ message: string }>("/auth/logout", json("POST")),
  verify: (token: string) => request<{ message: string }>("/auth/verify-email", json("POST", { token })),
  resend: () => request<{ message: string; developmentToken?: string }>("/auth/resend-verification", json("POST")),
  passwordReset: (email: string) => request<{ message: string; developmentToken?: string }>("/auth/password-reset", json("POST", { email })),
  resetPassword: (token: string, password: string) => request<{ message: string }>("/auth/reset-password", json("POST", { token, password })),
  account: () => request<AccountData>("/account"),
  profile: (data: object) => request<User>("/account/profile", json("PUT", data)),
  saveAddress: (data: Omit<Address, "id">, id?: number) => request<Address>(id ? `/account/addresses/${id}` : "/account/addresses", json(id ? "PUT" : "POST", data)),
  deleteAddress: (id: number) => request<{ message: string }>(`/account/addresses/${id}`, json("DELETE")),
  wishlist: () => request<Product[]>("/account/wishlist"),
  saveWishlist: (id: number) => request<{ message: string }>(`/account/wishlist/${id}`, json("POST")),
  removeWishlist: (id: number) => request<{ message: string }>(`/account/wishlist/${id}`, json("DELETE")),
  readNotifications: () => request<{ message: string }>("/account/notifications/read", json("POST")),
  history: (_email?: string) => request<Order[]>("/orders/history"),
  track: (number: string) => request<Order>(`/orders/track/${encodeURIComponent(number)}`),
  checkout: (key: string, data: object) => request<Order>(`/orders/checkout/${key}`, json("POST", data)),
  staff: () => request<StaffData>("/orders/staff"),
  status: (n: string, data: object) => request<Order>(orderPath(n) + "/status", json("PATCH", data)),
  contact: (n: string, data: object) => request<Order>(orderPath(n) + "/contact", json("POST", data)),
  bankPayment: (n: string) => request<Order>(orderPath(n) + "/bank-payment", json("POST")),
  amend: (n: string, data: object) => request<Order>(orderPath(n) + "/amend", json("PATCH", data)),
  pick: (n: string, itemId: number, quantity: number) => request<Order>(orderPath(n) + "/pick", json("PATCH", { itemId, quantity })),
  cancel: (n: string, reason: string) => request<Order>(orderPath(n) + "/cancel", json("POST", { reason })),
  returnRequest: (n: string, data: object) => request<Order>(orderPath(n) + "/return", json("POST", data)),
  receiveReturn: (n: string, id: number, data: object) => request<Order>(orderPath(n) + `/returns/${id}/receive`, json("POST", data)),
  refund: (n: string, id: number) => request<Order>(orderPath(n) + `/returns/${id}/refund`, json("POST")),
  inventory: () => request<InventoryData>("/inventory"),
  stockHistory: (id?: number) => request<StockMovement[]>("/inventory/history" + (id ? `?variantId=${id}` : "")),
  adjustStock: (data: object) => request<unknown>("/inventory/adjust", json("POST", data)),
  report: () => request<Report>("/reports/overview"),
  adminCategories: () => request<Category[]>("/admin/categories"),
  saveCategory: (data: object, id?: number) => request<Category>(id ? `/admin/categories/${id}` : "/admin/categories", json(id ? "PUT" : "POST", data)),
  adminProducts: () => request<Product[]>("/admin/products"),
  adminProduct: (id: number) => request<Product>(`/admin/products/${id}`),
  saveProduct: (data: object, id?: number) => request<Product>(id ? `/admin/products/${id}` : "/admin/products", json(id ? "PUT" : "POST", data)),
  saveVariant: (id: number, data: object, variantId?: number) => request<unknown>(`/admin/products/${id}/variants${variantId ? "/" + variantId : ""}`, json(variantId ? "PUT" : "POST", data)),
  promos: () => request<Promo[]>("/admin/promos"),
  savePromo: (data: object, id?: number) => request<Promo>(id ? `/admin/promos/${id}` : "/admin/promos", json(id ? "PUT" : "POST", data)),
  adminSettings: () => request<Settings>("/admin/settings"),
  saveSettings: (data: Settings) => request<Settings>("/admin/settings", json("PUT", data)),
  refreshRate: () => request<Settings>("/admin/settings/refresh-rate", json("POST")),
  users: () => request<AdminUser[]>("/admin/users"),
  createStaff: (data: object) => request<AdminUser>("/admin/users", json("POST", data)),
  changeRole: (id: number, data: object) => request<AdminUser>(`/admin/users/${id}/role`, json("PUT", data)),
  diagnostics: () => request<Diagnostic[]>("/admin/diagnostics"),
};

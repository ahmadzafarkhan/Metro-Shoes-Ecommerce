import { useEffect, useState } from "react";
import type { User } from "./types";
const userKey = "metro-session";
const eventName = "metro-session-changed";
const cacheKey = "metro-cart-cache";
let currentUser: User | null = null;
function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || "null") as T | null; }
  catch { try { localStorage.removeItem(key); } catch { /* unavailable storage */ } return null; }
}
function write(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* memory session still works */ } }
function erase(key: string) { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } }
function get(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
const loaded = read<User>(userKey);
if (loaded?.token && [1, 2, 3].includes(loaded.role)) currentUser = loaded;
const newKey = () => globalThis.crypto?.randomUUID?.() || `cart-${Date.now()}-${Math.random().toString(36).slice(2)}`;
function browserCartKey() { try { return sessionStorage.getItem("metro-cart"); } catch { return null; } }
function rememberCart(key: string) { try { sessionStorage.setItem("metro-cart", key); } catch { /* memory cart remains valid */ } }
let cartKey = currentUser?.cartKey || browserCartKey() || newKey();
rememberCart(cartKey);
export const session = {
  cartKey: () => cartKey,
  user: () => currentUser,
  save(user: User) {
    currentUser = { ...currentUser, ...user, token: user.token || currentUser?.token };
    write(userKey, JSON.stringify(currentUser));
    if (user.cartKey) { cartKey = user.cartKey; rememberCart(cartKey); erase(cacheKey); }
    if (user.role === 1 && user.region) write("metro-currency", user.region === "United Kingdom" ? "GBP" : "PKR");
    window.dispatchEvent(new Event(eventName));
  },
  clear() {
    currentUser = null; erase(userKey); erase(cacheKey);
    cartKey = newKey(); rememberCart(cartKey);
    window.dispatchEvent(new Event(eventName));
  },
  cacheCart: (cart: unknown) => { write(cacheKey, JSON.stringify({ cartKey, cart })); window.dispatchEvent(new Event("metro-cart-changed")); },
  cachedCart: <T>() => { const value=read<{cartKey:string;cart:T}>(cacheKey);return value?.cartKey===cartKey ? value.cart : null; },
  currency: () => get("metro-currency") === "GBP" ? "GBP" : "PKR",
  setCurrency: (currency: string) => write("metro-currency", currency === "GBP" ? "GBP" : "PKR"),
};
export function useAuthUser() {
  const [user, setUser] = useState(session.user);
  useEffect(() => {
    const update = () => setUser(session.user());
    window.addEventListener(eventName, update);
    return () => window.removeEventListener(eventName, update);
  }, []);
  return user;
}
export const roleHome = (user: User) => user.role === 3 ? "/admin" : user.role === 2 ? "/staff" : "/account";

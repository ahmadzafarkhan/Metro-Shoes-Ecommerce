import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { session, useAuthUser } from "../../lib/session";
import { Button } from "../ui/button";

export function BackOfficeLayout() {
  const user = useAuthUser();
  const nav = useNavigate();
  if (!user) return null;
  const admin = user.role === 3;
  const handler = admin || user.staffFunction === "OrderHandler";
  const warehouse = admin || user.staffFunction === "WarehouseDispatch";
  const links = [
    { path: admin ? "/admin" : "/staff", name: "Dashboard" },
    { path: "/staff/orders", name: "Order queue" },
    ...(warehouse ? [{ path: "/staff/picking", name: "Picking & packing" }, { path: "/staff/dispatch", name: "Dispatch & delivery" }] : []),
    { path: "/staff/returns", name: "Returns & cancellations" },
    { path: "/staff/inventory", name: "Live inventory" },
    { path: "/staff/inventory/history", name: "Stock history" },
    ...(admin ? [
      { path: "/admin/catalogue", name: "Catalogue" }, { path: "/admin/categories", name: "Categories" },
      { path: "/admin/promotions", name: "Promo codes" }, { path: "/admin/settings", name: "Pricing & rates" },
      { path: "/admin/users", name: "Users & roles" }, { path: "/admin/reports", name: "Sales reports" },
      { path: "/admin/diagnostics", name: "System logs" }
    ] : []),
  ];
  async function signOut() { try { await api.logout(); } catch { /* clear expired session */ } session.clear(); nav("/login", { replace: true }); }
  return <div className="min-h-screen bg-[#fffdf9]">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4">
      <div className="font-display text-xl font-semibold text-wine">METRO SHOES / BACK OFFICE</div>
      <div className="flex items-center gap-3 text-sm"><span>{user.fullName} · {admin ? "Administrator" : handler ? "Order Handler" : "Warehouse / Dispatch"}</span><Button variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button></div>
    </header>
    <div className="grid min-h-[calc(100vh-76px)] md:grid-cols-[224px_1fr]">
      <aside className="bg-[#4e1021] p-4 text-white"><p className="mb-3 text-xs font-bold tracking-widest text-rose-200">WORKSPACE</p>
        <nav className="flex flex-wrap gap-1 md:flex-col">{links.map(l => <NavLink key={l.path} to={l.path} end className={({ isActive }) => `rounded px-3 py-2 text-sm ${isActive ? "bg-white text-wine font-semibold" : "hover:bg-rose-900"}`}>{l.name}</NavLink>)}</nav>
      </aside>
      <main className="min-w-0 p-5 md:p-8"><Outlet/></main>
    </div>
  </div>;
}

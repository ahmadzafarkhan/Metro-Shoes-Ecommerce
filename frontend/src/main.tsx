import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import "./styles/index.css";
import { AppShell } from "./components/layout/AppShell";
import { AppErrorBoundary } from "./components/layout/AppErrorBoundary";
import { BackOfficeLayout } from "./components/layout/BackOfficeLayout";
import { RoleRoute } from "./components/layout/RoleRoute";
import { HomePage } from "./pages/HomePage";
import { ShopPage } from "./pages/ShopPage";
import { ProductPage } from "./pages/ProductPage";
import { CartPage } from "./pages/CartPage";
import { LoginPage, SignUpPage, VerifyEmailPage, ForgotPasswordPage, ResetPasswordPage } from "./pages/AuthPages";
import { CheckoutPage } from "./pages/CheckoutPage";
import { AccountPage } from "./pages/AccountPage";
import { OrderHistoryPage, TrackingPage } from "./pages/OrderPages";
import { StaffPage } from "./pages/StaffPage";
import { WishlistPage } from "./pages/WishlistPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OrderQueuePage, StaffOrderDetailPage, ConfirmationPage, AmendOrderPage } from "./pages/staff/OrderQueuePage";
import { PickingPage, DispatchPage, ReturnsPage } from "./pages/staff/WarehousePages";
import { InventoryPage, StockHistoryPage } from "./pages/staff/InventoryPages";
import { AdminCataloguePage, AdminProductPage, CategoriesPage } from "./pages/admin/CataloguePages";
import { PromotionsPage, SettingsPage } from "./pages/admin/PromotionPages";
import { UsersPage, SalesReportsPage, DiagnosticsPage } from "./pages/admin/AdministrationPages";
import { SizeGuidePage, OrderConfirmationPage } from "./pages/CustomerExtraPages";

function CustomerLayout(){return <AppShell><Outlet/></AppShell>}
createRoot(document.getElementById("root")!).render(<StrictMode><AppErrorBoundary><BrowserRouter><Routes>
  <Route element={<CustomerLayout/>}>
    <Route path="/" element={<HomePage/>}/><Route path="/shop" element={<ShopPage/>}/><Route path="/products/:id" element={<ProductPage/>}/><Route path="/size-guide" element={<SizeGuidePage/>}/><Route path="/cart" element={<CartPage/>}/>
    <Route path="/login" element={<LoginPage/>}/><Route path="/signup" element={<SignUpPage/>}/><Route path="/verify-email" element={<VerifyEmailPage/>}/><Route path="/forgot-password" element={<ForgotPasswordPage/>}/><Route path="/reset-password" element={<ResetPasswordPage/>}/>
    <Route path="/checkout" element={<RoleRoute roles={[1]}><CheckoutPage/></RoleRoute>}/>
    <Route path="/account" element={<RoleRoute roles={[1]}><AccountPage/></RoleRoute>}/>
    <Route path="/orders" element={<RoleRoute roles={[1]}><OrderHistoryPage/></RoleRoute>}/>
    <Route path="/order-confirmation/:number" element={<RoleRoute roles={[1]}><OrderConfirmationPage/></RoleRoute>}/>
    <Route path="/track/:number?" element={<TrackingPage/>}/>
    <Route path="/wishlist" element={<RoleRoute roles={[1]}><WishlistPage/></RoleRoute>}/>
    <Route path="*" element={<NotFoundPage/>}/>
  </Route>
  <Route path="/staff" element={<RoleRoute roles={[2,3]}><BackOfficeLayout/></RoleRoute>}>
    <Route index element={<StaffPage/>}/><Route path="orders" element={<OrderQueuePage/>}/><Route path="orders/:number" element={<StaffOrderDetailPage/>}/>
    <Route path="orders/:number/confirm" element={<RoleRoute roles={[2,3]} responsibility="OrderHandler"><ConfirmationPage/></RoleRoute>}/>
    <Route path="orders/:number/amend" element={<RoleRoute roles={[2,3]} responsibility="OrderHandler"><AmendOrderPage/></RoleRoute>}/>
    <Route path="picking" element={<RoleRoute roles={[2,3]} responsibility="WarehouseDispatch"><PickingPage/></RoleRoute>}/>
    <Route path="dispatch" element={<RoleRoute roles={[2,3]} responsibility="WarehouseDispatch"><DispatchPage/></RoleRoute>}/>
    <Route path="returns" element={<ReturnsPage/>}/><Route path="inventory" element={<InventoryPage/>}/><Route path="inventory/history" element={<StockHistoryPage/>}/>
  </Route>
  <Route path="/admin" element={<RoleRoute roles={[3]}><BackOfficeLayout/></RoleRoute>}>
    <Route index element={<StaffPage/>}/><Route path="catalogue" element={<AdminCataloguePage/>}/><Route path="catalogue/:id" element={<AdminProductPage/>}/><Route path="categories" element={<CategoriesPage/>}/>
    <Route path="promotions" element={<PromotionsPage/>}/><Route path="settings" element={<SettingsPage/>}/><Route path="users" element={<UsersPage/>}/><Route path="reports" element={<SalesReportsPage/>}/><Route path="diagnostics" element={<DiagnosticsPage/>}/>
  </Route>
</Routes></BrowserRouter></AppErrorBoundary></StrictMode>);

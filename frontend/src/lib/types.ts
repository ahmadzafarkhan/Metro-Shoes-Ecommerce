export type UserRole = 1 | 2 | 3;
export type StaffFunction = "OrderHandler" | "WarehouseDispatch";
export type User = {
  id: number; fullName: string; email: string; mobile: string; region: string;
  role: UserRole; roleName: string; staffFunction?: StaffFunction | null; emailVerified: boolean;
  token?: string; cartKey?: string | null; developmentToken?: string | null;
};
export type Variant = {
  id: number; sku: string; size: string; colour: string; material?: string; availableStock: number;
  stockOnHand?: number; stockReserved?: number; isActive?: boolean;
};
export type Product = {
  id: number; name: string; productCode: string; subCategory: string; description: string;
  pricePkr: number; salePricePkr?: number | null; imageKey: string; category: string; categorySlug: string;
  categoryId?: number; isActive?: boolean; isDiscontinued?: boolean; variants: Variant[];
};
export type CartLine = { variantId: number; name: string; size: string; colour: string; quantity: number; unitPrice: number; availableStock: number; imageKey: string; isSale: boolean };
export type Cart = {
  lines: CartLine[]; subtotal: number; bundleDiscount: number; loyaltyDiscount: number; loyaltyTier: string;
  promoDiscount: number; discountTotal: number; goodsTotal: number; delivery: number; taxIncluded: number;
  total: number; promoError?: string | null; currency: string; exchangeRate: number; taxRate: number; messages: string[];
};
export type OrderItem = { id: number; productVariantId: number; sku?: string; productName: string; variantDescription: string; unitPrice: number; quantity: number; pickedQuantity: number; isSale: boolean };
export type ReturnRecord = { id: number; orderItemId: number; quantity: number; reason: string; status: string; condition?: string; refundMethod?: string; refundAmount: number; createdUtc: string };
export type Order = {
  id: number; orderNumber: string; status: string; currency: string; goodsTotal: number; discountTotal: number;
  deliveryCharge: number; taxIncluded: number; grandTotal: number; paymentMethod: string; paymentState: string;
  deliveryAddress: string; createdUtc: string; deliveredUtc?: string; courierName?: string; trackingNumber?: string;
  deliveryAttempts: number; confirmationDeadline: string; exchangeRate: number; promoCode?: string;
  customer?: { id: number; fullName: string; email: string; mobile: string; region: string };
  items: OrderItem[]; history: { status: string; note: string; updatedBy: string; createdUtc: string }[];
  contacts: { id: number; method: string; outcome: string; notes: string; staffName: string; createdUtc: string }[];
  returns: ReturnRecord[];
};
export type StaffData = { orders: Order[]; lowStock: { id: number; sku: string; name: string; colour: string; size: string; available: number }[] };
export type InventoryVariant = { id: number; sku: string; productId: number; name: string; category: string; size: string; colour: string; material: string; stockOnHand: number; stockReserved: number; available: number; isActive: boolean };
export type InventoryData = { threshold: number; variants: InventoryVariant[] };
export type StockMovement = { id: number; productVariantId: number; sku: string; type: string; quantity: number; reason: string; relatedOrderNumber?: string; performedBy: string; createdUtc: string };
export type Category = { id: number; name: string; slug: string; isActive: boolean };
export type Promo = { id: number; code: string; percentOff: number; fixedAmountPkr?: number | null; minimumSpendPkr: number; startUtc: string; endUtc: string; usageLimit: number; perCustomerLimit: number; timesUsed: number; isActive: boolean };
export type Settings = {
  id: number; exchangeRate: number; rateUpdatedUtc: string; conversionMargin: number; pakistanTax: number; ukTax: number;
  pkrMinimum: number; pkrMaximum: number; gbpMinimum: number; gbpMaximum: number; discountCap: number; bundlePercent: number;
  silverThreshold: number; goldThreshold: number; silverPercent: number; goldPercent: number; lowStockThreshold: number;
};
export type PublicSettings = Pick<Settings, "exchangeRate" | "rateUpdatedUtc" | "conversionMargin" | "pakistanTax" | "ukTax"> & { gbpCheckoutAvailable: boolean };
export type AdminUser = { id: number; fullName: string; email: string; mobile: string; role: UserRole; roleName: string; staffFunction: 1 | 2 | null; isActive: boolean; emailVerified: boolean };
export type Report = { awaitingConfirmation: number; dailySales: number; weeklySales: number; lowStockCount: number; ordersByStatus: { name: string; count: number }[]; categorySales: { name: string; total: number }[]; bestSellers: { name: string; quantity: number }[]; durations: { stage: string; averageHours: number }[]; confirmed: number; cancelled: number; confirmationPercent: number };
export type Address = { id: number; label: string; line1: string; city: string; provinceOrPostcode: string; country: string };
export type Notification = { id: number; subject: string; message: string; channel: string; createdUtc: string; isRead: boolean };
export type AccountData = { user: User; addresses: Address[]; notifications: Notification[] };
export type Diagnostic = { id: number; message: string; path: string; createdUtc: string };

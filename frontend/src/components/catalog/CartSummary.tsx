import type { Cart } from "../../lib/types";
import { money } from "../../lib/utils";
import { Card } from "../ui/card";
import type { ReactNode } from "react";
export function CartSummary({cart,children,cod=false}:{cart:Cart;children?:ReactNode;cod?:boolean}){
  const currency=cart.currency;const fee=cod?100:0;
  const rows:[string,string][]=[["Subtotal",money(cart.subtotal,currency)]];
  if(cart.bundleDiscount>0)rows.push(["Bundle offer",`−${money(cart.bundleDiscount,currency)}`]);
  if(cart.loyaltyDiscount>0)rows.push([`Loyalty (${cart.loyaltyTier})`,`−${money(cart.loyaltyDiscount,currency)}`]);
  if(cart.promoDiscount>0)rows.push(["Promo discount",`−${money(cart.promoDiscount,currency)}`]);
  rows.push(["Goods after discounts",money(cart.goodsTotal,currency)],["Delivery",cart.delivery?money(cart.delivery,currency):"Free"]);
  if(fee)rows.push(["Cash on delivery fee",money(fee,currency)]);
  return <Card className="h-fit space-y-4 bg-[#faf5ed] p-5"><h2 className="text-2xl">Order summary</h2><dl className="space-y-2 text-sm">{rows.map(([l,v])=><div key={l} className={`flex justify-between gap-3 ${l.includes("discount")||l.includes("Loyalty")||l.includes("Bundle")?"text-emerald-700":""}`}><dt>{l}</dt><dd className="font-medium">{v}</dd></div>)}<div className="flex justify-between border-t pt-3 text-base font-bold"><dt>Order total</dt><dd>{money(cart.total+fee,currency)}</dd></div><div className="flex justify-between text-xs text-stone-500"><dt>Tax included{fee?" (estimated)":""}</dt><dd>{money((cart.total+fee)*(cart.taxRate??(currency==="GBP"?20:18))/(100+(cart.taxRate??(currency==="GBP"?20:18))),currency)}</dd></div></dl>{children}</Card>;
}

import { Link, useParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { LoadState, PageTitle, Panel, Status, Table, useLoad } from "../components/ui/feedback";
import { api } from "../lib/api";
import { money } from "../lib/utils";
export function SizeGuidePage(){
  return <div className="space-y-5"><PageTitle title="Shoe size guide" subtitle="Use the size guide before selecting a shoe variant."/><Panel><Table columns={["UK size","EU size","Approx. foot length (cm)"]} rows={[["3","36","22.5"],["4","37","23.0"],["5","38","24.0"],["6","39","24.5"],["7","40","25.5"],["8","41","26.0"]]}/><p className="text-sm text-stone-600">Measure from heel to the longest toe. If you are between sizes, consider the larger size.</p><Button asChild><Link to="/shop?category=shoes">Shop shoes</Link></Button></Panel></div>;
}
export function OrderConfirmationPage(){
  const {number=""}=useParams();const state=useLoad(()=>api.track(number),number);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const o=state.data;
  return <Panel className="mx-auto max-w-3xl bg-cream"><Status value={o.status}/><h1 className="text-4xl">Thank you, {o.customer?.fullName?.split(" ")[0]||"customer"}!</h1><h2 className="text-xl">{o.orderNumber}</h2><p className="text-stone-600">Your order has been received. Check tracking for its current status.</p><p>Order total: {money(o.grandTotal,o.currency)}</p><p className="text-sm text-stone-600">Tax included: {money(o.taxIncluded,o.currency)} · Delivery: {money(o.deliveryCharge,o.currency)}</p><Button asChild><Link to={`/track/${o.orderNumber}`}>Track my order</Link></Button><Button asChild variant="outline" className="ml-2"><Link to="/shop">Continue shopping</Link></Button></Panel>;
}

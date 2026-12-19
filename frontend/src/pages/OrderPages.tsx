import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { EmptyState, LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, useAction, useLoad, humanize } from "../components/ui/feedback";
import { api } from "../lib/api";
import { useAuthUser } from "../lib/session";
import type { Order } from "../lib/types";
import { money } from "../lib/utils";

export function OrderHistoryPage(){
  const state=useLoad(()=>api.history());
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Order history" subtitle="Manage orders, tracking, cancellations and returns."/><Notice error={state.error}/>{state.data.length?state.data.map(o=><Panel key={o.orderNumber}><div className="flex justify-between flex-wrap gap-4"><div><h2 className="text-xl">{o.orderNumber}</h2><p className="mt-1 text-xs text-stone-500">{new Date(o.createdUtc).toLocaleDateString()}</p><p className="mt-2 text-sm">{o.items.map(i=>i.productName).join(", ")}</p></div><div className="text-right"><Status value={o.status}/><p className="mt-2 font-bold">{money(o.grandTotal,o.currency)}</p></div></div><Button asChild variant="outline"><Link to={`/track/${o.orderNumber}`}>Track / manage order</Link></Button></Panel>):<EmptyState title="No orders yet" message="Your orders will appear here after checkout." link="/shop" linkText="Start shopping"/>}</div>;
}
export function TrackingPage(){
  const user=useAuthUser();const {number=""}=useParams();
  if(!user)return <EmptyState title="Track your order" message="Sign in to see your own order details." link="/login" linkText="Sign in"/>;
  return <TrackingLookup key={number} number={number}/>;
}
function TrackingLookup({number}:{number:string}){
  const [lookup,setLookup]=useState(number);const nav=useNavigate();
  return <div className="space-y-5"><PageTitle title="Track your order" subtitle="See the latest confirmation and delivery updates."/><form className="flex items-end gap-3" onSubmit={e=>{e.preventDefault();nav(`/track/${encodeURIComponent(lookup.trim())}`)}}><LabelInput label="Order number" value={lookup} change={setLookup}/><Button>Track order</Button></form>{number&&<TrackedOrder number={number}/>}</div>;
}
function TrackedOrder({number}:{number:string}){
  const state=useLoad(()=>api.track(number),number);
  const user=useAuthUser();
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const o=state.data;const stages=["AwaitingConfirmation","Confirmed","PickingPacking","Dispatched","OutForDelivery","Delivered"];
  return <><Notice error={state.error}/><div className="grid gap-6 lg:grid-cols-[1fr_320px]"><Panel title={o.orderNumber}><Status value={o.status}/>{o.courierName&&<p className="text-sm">{o.courierName} · {o.trackingNumber}</p>}<div className="space-y-4">{stages.map(s=>{const h=o.history.find(h=>h.status===s);return <div className="flex gap-3" key={s}><span className={h?"text-wine":"text-stone-300"}>{h?"●":"○"}</span><div><b>{humanize(s)}</b><p className="text-xs text-stone-500">{h?new Date(h.createdUtc).toLocaleString()+" · "+h.note:"Awaiting update"}</p></div></div>})}</div>{o.history.filter(h=>!stages.includes(h.status)).map((h,i)=><div className="rounded bg-cream p-3 text-sm" key={i}>{humanize(h.status)} · {h.note}</div>)}<Button variant="outline" onClick={state.reload}>Refresh status</Button></Panel><Panel title="Order summary">{o.items.map(i=><p key={i.id} className="text-sm">{i.productName} × {i.quantity}</p>)}<p className="border-t pt-3 font-semibold">{money(o.grandTotal,o.currency)}</p><p className="text-sm text-stone-500">{o.deliveryAddress}</p><p className="text-sm">Payment: {o.paymentState}</p><Button asChild variant="outline"><Link to="/orders">Order history</Link></Button></Panel></div>{user?.role===1&&<CustomerOrderActions order={o} reload={state.reload}/>}</>;
}
function CustomerOrderActions({order,reload}:{order:Order;reload:()=>void}){
  const [reason,setReason]=useState("");const [itemId,setItemId]=useState(String(order.items[0]?.id??""));const [qty,setQty]=useState("1");const [returnReason,setReturnReason]=useState("Incorrect size");const action=useAction(reload);
  const eligibleItems=order.items.filter(i=>!/(earring|pierced)/i.test(i.productName)&&i.quantity>order.returns.filter(r=>r.orderItemId===i.id).reduce((n,r)=>n+r.quantity,0));
  const canReturn=["Delivered","ReturnRequest","ReturnReceived","Refunded"].includes(order.status)&&!!order.deliveredUtc&&Date.now()-new Date(order.deliveredUtc).getTime()<=14*86400000&&eligibleItems.length>0;
  return <div className="space-y-5"><Notice error={action.error} message={action.message}/>{["AwaitingConfirmation","Confirmed"].includes(order.status)&&<Panel title="Cancel order"><form className="space-y-3" onSubmit={e=>{e.preventDefault();void action.run(()=>api.cancel(order.orderNumber,reason),"Order cancelled.");}}><LabelInput label="Cancellation reason" value={reason} change={setReason}/><Button disabled={action.busy||!reason.trim()}>Confirm cancellation</Button></form></Panel>}{canReturn&&<Panel title="Request a return"><form className="space-y-3" onSubmit={e=>{e.preventDefault();void action.run(()=>api.returnRequest(order.orderNumber,{orderItemId:eligibleItems.some(i=>i.id===Number(itemId))?Number(itemId):eligibleItems[0].id,quantity:Number(qty),reason:returnReason}),"Return request submitted.");}}><SelectField label="Item" value={itemId} change={setItemId} options={eligibleItems.map(i=>({value:i.id,label:i.productName}))}/><LabelInput label="Quantity" type="number" min={1} value={qty} change={setQty}/><SelectField label="Return reason" value={returnReason} change={setReturnReason} options={["Incorrect size","Faulty item","Incorrect item","Changed my mind"]}/><p className="text-xs text-stone-500">14-day returns for unworn items in original packaging. Pierced jewellery cannot be returned.</p><Button disabled={action.busy}>Submit return request</Button></form></Panel>}{order.returns.length>0&&<Panel title="Return history">{order.returns.map(r=><div key={r.id} className="border-b pb-2 text-sm">RET-{r.id} · {r.reason} · <Status value={r.status}/> {r.refundAmount>0&&money(r.refundAmount,order.currency)}</div>)}</Panel>}</div>;
}

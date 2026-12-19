import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import { OrderSummary, OrderTimeline } from "../../components/backoffice/OrderSummary";
import type { Order, ReturnRecord } from "../../lib/types";
import { useAuthUser } from "../../lib/session";
import { money } from "../../lib/utils";

function OrderChooser({ orders, value, change }: { orders: Order[]; value: string; change: (s: string) => void }) {
  return <SelectField label="Select order" value={value} change={change} options={[{ value: "", label: "Select an order" }, ...orders.map(o => ({ value: o.orderNumber, label: `${o.orderNumber} · ${o.status}` }))]}/>;
}
export function PickingPage() {
  const state = useLoad(api.staff);
  const [selected, setSelected] = useState("");
  const [sku, setSku] = useState("");
  const action = useAction(state.reload);
  if (!state.data) return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const orders = state.data.orders.filter(o => ["Confirmed", "PickingPacking"].includes(o.status));
  const order = orders.find(o => o.orderNumber === selected);
  return <div className="space-y-5"><PageTitle title="Picking & packing" subtitle="Start the pick list after confirmation. Check or scan each SKU before dispatch."/>
    <Notice error={state.error || action.error} message={action.message}/><Panel title="Confirmed order queue"><OrderChooser orders={orders} value={selected} change={setSelected}/><Table columns={["Order", "Customer", "Status"]} rows={orders.map(o => [<button className="font-semibold text-wine underline" key={o.id} onClick={() => setSelected(o.orderNumber)}>{o.orderNumber}</button>,o.customer?.fullName,<Status key={o.id} value={o.status}/>])}/></Panel>
    {order && <div className="space-y-5"><OrderSummary order={order}/><Panel title="Pick list">
      {order.status === "Confirmed" && <Button onClick={() => void action.run(() => api.status(order.orderNumber, { status: "PickingPacking", note: "Started picking" }))} disabled={action.busy}>Start picking</Button>}
      <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); const item = order.items.find(i => i.sku?.toLowerCase() === sku.trim().toLowerCase()); if (item) void action.run(() => api.pick(order.orderNumber,item.id,Math.min(item.quantity,item.pickedQuantity+1)), "Item scanned."); else void action.run(() => Promise.reject(new Error("SKU not found on this pick list."))); setSku(""); }}>
        <LabelInput label="Scan or enter SKU" value={sku} change={setSku}/><Button disabled={action.busy || order.status !== "PickingPacking"}>Scan</Button>
      </form>
      <Table columns={["SKU", "Product", "Required", "Picked", "Action"]} rows={order.items.map(i => [i.sku,i.productName,i.quantity,i.pickedQuantity,<Button key={i.id} size="sm" disabled={action.busy || order.status !== "PickingPacking"} onClick={() => void action.run(() => api.pick(order.orderNumber,i.id,i.quantity))}>Mark picked</Button>])}/>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => window.print()}>Print invoice / packing slip</Button><Button asChild><Link to="/staff/dispatch">Open dispatch</Link></Button></div>
    </Panel></div>}
  </div>;
}

export function DispatchPage() {
  const state = useLoad(api.staff);
  const [selected, setSelected] = useState("");
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [reason, setReason] = useState("");
  const action = useAction(state.reload);
  if (!state.data) return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const orders = state.data.orders.filter(o => ["PickingPacking", "Dispatched", "OutForDelivery", "NotDelivered", "Delivered", "ReturnToSender"].includes(o.status));
  const order = orders.find(o => o.orderNumber === selected);
  const send = (status: string) => { if (order) void action.run(() => api.status(order.orderNumber, { status, note: reason, courierName: courier, trackingNumber: tracking })); };
  return <div className="space-y-5"><PageTitle title="Dispatch & delivery" subtitle="Record courier details, tracking, delivery attempts and cash collection."/>
    <Notice error={state.error || action.error} message={action.message}/><Panel><OrderChooser orders={orders} value={selected} change={setSelected}/><Table columns={["Order", "Status", "Courier", "Tracking", "Attempts"]} rows={orders.map(o => [<button key={o.id} onClick={() => setSelected(o.orderNumber)} className="text-wine underline">{o.orderNumber}</button>,<Status key={o.id} value={o.status}/>,o.courierName || "—",o.trackingNumber || "—",o.deliveryAttempts])}/></Panel>
    {order && <><div className="grid gap-5 lg:grid-cols-2"><OrderSummary order={order}/><Panel title="Delivery update">
      {order.status === "PickingPacking" && <form className="space-y-4" onSubmit={e => { e.preventDefault(); send("Dispatched"); }}>
        <LabelInput label="Courier name" value={courier} change={setCourier}/><LabelInput label="Tracking number" value={tracking} change={setTracking}/>
        <p className="text-sm">{order.items.reduce((n,i) => n+i.pickedQuantity,0)} / {order.items.reduce((n,i) => n+i.quantity,0)} items picked</p>
        <Button disabled={action.busy || order.items.some(i => i.pickedQuantity !== i.quantity)}>Record dispatch</Button>
      </form>}
      {(order.status === "Dispatched" || order.status === "NotDelivered") && <><Button disabled={action.busy} onClick={() => send("OutForDelivery")}>Mark out for delivery</Button>{order.status === "NotDelivered" && <Button variant="outline" disabled={action.busy} onClick={() => send("ReturnToSender")}>Return to sender</Button>}</>}
      {order.status === "OutForDelivery" && <><p className="text-sm">Delivery attempt {order.deliveryAttempts+1} of 3.</p><Button disabled={action.busy} onClick={() => send("Delivered")}>{order.paymentMethod === "Cash on delivery" ? "Mark delivered & record cash" : "Mark delivered"}</Button><LabelInput label="Failed delivery reason" value={reason} change={setReason}/><Button variant="outline" disabled={action.busy || !reason.trim()} onClick={() => send("NotDelivered")}>Record failed attempt</Button></>}
      {["Delivered","ReturnToSender"].includes(order.status) && <p className="text-sm text-stone-600">Delivery workflow complete.</p>}
    </Panel></div><OrderTimeline order={order}/></>}
  </div>;
}

export function ReturnsPage() {
  const state = useLoad(api.staff);
  const user = useAuthUser();
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  const action = useAction(state.reload);
  if (!state.data) return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const canCancel = user?.role === 3 || user?.staffFunction === "OrderHandler";
  const canReceive = user?.role === 3 || user?.staffFunction === "WarehouseDispatch";
  const order = state.data.orders.find(o => o.orderNumber === selected);
  const requests = state.data.orders.flatMap(o => o.returns.map(r => ({ order: o, entry: r })));
  return <div className="space-y-5"><PageTitle title="Cancellations & returns" subtitle="Record cancellations, receive items, restore resellable stock, and process refunds."/>
    <Notice error={state.error || action.error} message={action.message}/><Panel title="Return queue"><Table columns={["Return", "Order", "Reason", "Status", "Action"]} rows={requests.map(({order:o,entry:r}) => [`RET-${r.id}`,o.orderNumber,r.reason,<Status key={r.id} value={r.status}/>,<button key={r.id} onClick={() => setSelected(o.orderNumber)} className="text-wine underline">Open</button>])}/></Panel>
    <Panel title="Manage order"><OrderChooser orders={state.data.orders} value={selected} change={setSelected}/>{order && <><OrderSummary order={order}/>{canCancel && ["AwaitingConfirmation","Confirmed","PickingPacking"].includes(order.status) && <div className="space-y-3"><LabelInput label="Cancellation reason" value={reason} change={setReason}/><Button disabled={action.busy || !reason.trim()} onClick={() => void action.run(() => api.cancel(order.orderNumber,reason),"Order cancelled and stock updated.")}>Cancel order</Button></div>}
      {order.returns.map(r => <ReturnProcessor key={r.id} order={order} entry={r} canReceive={canReceive} reload={state.reload}/>)}
    </>}</Panel>
  </div>;
}
function ReturnProcessor({ order, entry, canReceive, reload }: { order: Order; entry: ReturnRecord; canReceive: boolean; reload: () => void }) {
  const item = order.items.find(i => i.id === entry.orderItemId);
  const [condition, setCondition] = useState("Resellable");
  const [refundMethod, setRefundMethod] = useState(item?.isSale ? "Store credit" : "Original payment");
  const [refundDelivery, setRefundDelivery] = useState(false);
  const action = useAction(reload);
  return <Panel title={`Return RET-${entry.id}`}><Notice error={action.error} message={action.message}/><p>{item?.productName} × {entry.quantity} · {entry.reason}</p><Status value={entry.status}/>
    {entry.status === "Requested" && canReceive && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void action.run(() => api.receiveReturn(order.orderNumber,entry.id,{condition,refundMethod,refundDelivery}),"Return received."); }}>
      <SelectField label="Condition" value={condition} change={setCondition} options={["Resellable","Damaged","Worn"]}/>
      <SelectField label="Refund method" value={refundMethod} change={setRefundMethod} options={item?.isSale ? ["Store credit","Exchange"] : ["Original payment"]}/>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={refundDelivery} onChange={e => setRefundDelivery(e.target.checked)}/> Refund delivery if faulty or incorrect</label>
      <Button disabled={action.busy}>Receive return</Button></form>}
    {entry.status === "Received" && canReceive && <><p>Refund amount: {money(entry.refundAmount,order.currency)}</p><Button disabled={action.busy} onClick={() => void action.run(() => api.refund(order.orderNumber,entry.id),"Refund recorded.")}>Record refund</Button></>}
  </Panel>;
}

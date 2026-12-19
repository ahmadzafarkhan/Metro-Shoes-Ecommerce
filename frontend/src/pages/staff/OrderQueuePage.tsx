import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import { OrderSummary, OrderTimeline } from "../../components/backoffice/OrderSummary";
import { useAuthUser } from "../../lib/session";
import { money } from "../../lib/utils";

export function OrderQueuePage() {
  const user = useAuthUser();
  const { data, error, loading, reload } = useLoad(api.staff);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  if (!data) return <LoadState loading={loading} error={error} retry={reload}/>;
  const list = data.orders.filter(o => (status === "All" || o.status === status) && [o.orderNumber, o.customer?.email, o.customer?.fullName].some(v => v?.toLowerCase().includes(search.toLowerCase())));
  const handler = user?.role === 3 || user?.staffFunction === "OrderHandler";
  return <><PageTitle title="Order queue" subtitle="Manage customer confirmation and view all processing stages." action={<Button variant="outline" onClick={reload}>Refresh</Button>}/>
    <Notice error={error}/><div className="mb-5 grid gap-3 sm:grid-cols-2"><label className="text-sm">Search<Input className="mt-1" placeholder="Order number, name or email" value={search} onChange={e => setSearch(e.target.value)}/></label><SelectField label="Status" value={status} change={setStatus} options={["All", ...Array.from(new Set(data.orders.map(o => o.status)))]}/></div>
    <Table columns={["Order", "Customer", "Total", "Status", "Action"]} rows={list.map(o => [
      o.orderNumber, o.customer?.fullName, money(o.grandTotal,o.currency), <Status key={o.id} value={o.status}/>,
      <Button key={o.id} size="sm" variant="outline" asChild><Link to={handler && o.status === "AwaitingConfirmation" ? `/staff/orders/${o.orderNumber}/confirm` : `/staff/orders/${o.orderNumber}`}>Open order</Link></Button>
    ])}/>
    <p className="mt-4 text-sm text-stone-600">Confirmation expires after 24 hours, or 48 hours for bank transfers. No more than three contact attempts may be recorded.</p>
  </>;
}

export function StaffOrderDetailPage() {
  const { number = "" } = useParams();
  const { data: order, error, loading, reload } = useLoad(() => api.track(number), number);
  if (!order) return <LoadState loading={loading} error={error} retry={reload}/>;
  return <div className="space-y-5"><PageTitle title="Order details" subtitle={number} action={<Button asChild variant="outline"><Link to="/staff/orders">Order queue</Link></Button>}/><Notice error={error}/><OrderSummary order={order}/><OrderTimeline order={order}/></div>;
}

export function ConfirmationPage() {
  const { number = "" } = useParams();
  const { data: order, error, loading, reload } = useLoad(() => api.track(number), number);
  const action = useAction(reload);
  const [method, setMethod] = useState("Phone");
  const [outcome, setOutcome] = useState("Confirmed");
  const [notes, setNotes] = useState("");
  if (!order) return <LoadState loading={loading} error={error} retry={reload}/>;
  return <div className="space-y-5"><PageTitle title="Confirm order" subtitle={`${number} · Confirmation deadline ${new Date(order.confirmationDeadline).toLocaleString()}`} action={<Button asChild variant="outline"><Link to="/staff/orders">Order queue</Link></Button>}/>
    <Notice error={error || action.error} message={action.message}/><div className="grid gap-5 lg:grid-cols-2"><OrderSummary order={order}/><Panel title="Log customer contact">
      {order.status === "AwaitingConfirmation" ? <form className="space-y-4" onSubmit={e => { e.preventDefault(); void action.run(() => api.contact(number, { method, outcome, notes }), "Contact attempt saved."); }}>
        <SelectField label="Contact method" value={method} change={setMethod} options={order.paymentMethod === "Card" ? ["Phone", "Email", "SMS"] : ["Phone"]}/>
        <SelectField label="Outcome" value={outcome} change={setOutcome} options={["Confirmed", "Amended", "Cancelled by customer", "No response"]}/>
        <LabelInput label="Contact notes" value={notes} change={setNotes} required={false}/>
        <p className="text-sm text-stone-500">{order.contacts.length} / 3 attempts · COD and bank transfers require phone confirmation.</p>
        {order.paymentMethod === "Bank transfer" && order.paymentState !== "Paid" && <Button type="button" variant="outline" disabled={action.busy} onClick={() => void action.run(() => api.bankPayment(number), "Bank payment recorded.")}>Record bank payment</Button>}
        <div className="flex flex-wrap gap-2"><Button disabled={action.busy || order.contacts.length >= 3}>Record contact</Button><Button asChild variant="outline"><Link to={`/staff/orders/${number}/amend`}>Amend order</Link></Button></div>
      </form> : <p className="text-sm text-stone-600">This order is no longer awaiting confirmation.</p>}
    </Panel></div><Panel title="Contact history"><Table columns={["Time", "Method", "Outcome", "Staff member", "Notes"]} rows={order.contacts.map(c => [new Date(c.createdUtc).toLocaleString(), c.method, c.outcome, c.staffName, c.notes])}/></Panel><OrderTimeline order={order}/></div>;
}

export function AmendOrderPage() {
  const { number = "" } = useParams();
  const { data: order, error, loading, reload } = useLoad(() => api.track(number), number);
  if (!order) return <LoadState loading={loading} error={error} retry={reload}/>;
  return <><PageTitle title="Amend order" subtitle="Reduce quantities, remove items, or update the delivery address."/><AmendForm key={order.orderNumber + order.grandTotal + order.deliveryAddress} order={order} reload={reload}/></>;
}
function AmendForm({ order, reload }: { order: import("../../lib/types").Order; reload: () => void }) {
  const [address, setAddress] = useState(order.deliveryAddress);
  const [items, setItems] = useState(order.items.map(i => ({ itemId: i.id, quantity: i.quantity })));
  const action = useAction(reload);
  return <div className="grid gap-5 lg:grid-cols-2"><Panel title="Edit order"><Notice error={action.error} message={action.message}/><form className="space-y-4" onSubmit={e => { e.preventDefault(); void action.run(() => api.amend(order.orderNumber, { deliveryAddress: address, items }), "Order amended and totals recalculated."); }}>
    {order.items.map((i, index) => <LabelInput key={i.id} label={`${i.productName} (maximum ${i.quantity})`} value={items[index].quantity} type="number" min={0} change={v => setItems(prev => prev.map((x,j) => j === index ? { ...x, quantity: Number(v) } : x))}/>)}
    <LabelInput label="Delivery address" value={address} change={setAddress}/>
    <Button disabled={action.busy || order.status !== "AwaitingConfirmation"}>Recalculate and save</Button><Button asChild variant="outline" className="ml-2"><Link to={`/staff/orders/${order.orderNumber}/confirm`}>Return to confirmation</Link></Button>
  </form></Panel><OrderSummary order={order}/></div>;
}

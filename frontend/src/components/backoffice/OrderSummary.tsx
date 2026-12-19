import type { Order } from "../../lib/types";
import { money } from "../../lib/utils";
import { Panel, Table, Status } from "../ui/feedback";

export function OrderSummary({ order }: { order: Order }) {
  return <Panel title={order.orderNumber}>
    <Status value={order.status}/>
    <div className="text-sm leading-6 text-stone-600"><b>{order.customer?.fullName || "Customer"}</b><br/>{order.customer?.email} · {order.customer?.mobile}<br/>{order.deliveryAddress}<br/>Payment: {order.paymentMethod} · {order.paymentState}</div>
    <Table columns={["SKU / item", "Qty", "Unit price"]} rows={order.items.map(i => [<div key={i.id}><b>{i.productName}</b><p className="text-xs text-stone-500">{i.sku} · {i.variantDescription}</p></div>, i.quantity, money(i.unitPrice, order.currency)])}/>
    <dl className="space-y-1 text-sm">
      {[[ "Goods", order.goodsTotal ], [ "Discount", order.discountTotal ], [ "Delivery", order.deliveryCharge ], [ "Tax included", order.taxIncluded ], [ "Total", order.grandTotal ]].map(([label,value]) => <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="font-semibold">{money(Number(value), order.currency)}</dd></div>)}
    </dl>
  </Panel>;
}
export function OrderTimeline({ order }: { order: Order }) {
  return <Panel title="Status history"><Table columns={["Status", "Note", "By", "Time"]} rows={order.history.map((h,i) => [<Status key={i} value={h.status}/>, h.note, h.updatedBy, new Date(h.createdUtc).toLocaleString()])}/></Panel>;
}

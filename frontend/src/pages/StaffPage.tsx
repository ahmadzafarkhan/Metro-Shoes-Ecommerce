import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { LoadState, Notice, PageTitle, Panel, Status, Table, useLoad } from "../components/ui/feedback";
import { ReportsView } from "../components/backoffice/ReportsView";
import { money } from "../lib/utils";
import { useAuthUser } from "../lib/session";
export function StaffPage() {
  const user = useAuthUser();
  const { data, error, loading, reload } = useLoad(async () => {
    const [staff, report] = await Promise.all([api.staff(), api.report()]);
    return { staff, report };
  });
  const refresh=useRef(reload);refresh.current=reload;
  useEffect(()=>{const timer=window.setInterval(()=>refresh.current(),10000);return ()=>window.clearInterval(timer);},[]);
  if (!data) return <LoadState loading={loading} error={error} retry={reload}/>;
  const awaiting = data.staff.orders.filter(o => o.status === "AwaitingConfirmation");
  const handler = user?.role === 3 || user?.staffFunction === "OrderHandler";
  return <div className="space-y-5"><PageTitle title={user?.role===3?"Administrator dashboard":"Staff dashboard"} subtitle="Live order processing, sales and stock alerts." action={<Button variant="outline" onClick={reload}>Refresh dashboard</Button>}/>
    <Notice error={error}/>
    <Panel title="New orders awaiting confirmation"><Table columns={["Order", "Customer", "Payment", "Total", "Time remaining", "Action"]} rows={awaiting.map(o => [
      o.orderNumber, o.customer?.fullName, o.paymentMethod, money(o.grandTotal, o.currency),
      <Status key={o.id} value={`${Math.max(0, Math.ceil((new Date(o.confirmationDeadline).getTime() - Date.now()) / 3600000))} h remaining`}/>,
      <Button key={o.id} asChild size="sm" variant="outline"><Link to={handler ? `/staff/orders/${o.orderNumber}/confirm` : "/staff/orders"}>View</Link></Button>
    ])} empty="No new orders awaiting confirmation."/><Button asChild><Link to="/staff/orders">View order queue</Link></Button></Panel>
    <ReportsView report={data.report}/>
    <Panel title="Low-stock alerts"><Table columns={["SKU", "Product", "Variant", "Available"]} rows={data.staff.lowStock.map(v => [v.sku, v.name, `${v.colour} · ${v.size}`, <Status key={v.id} value={`Low stock: ${v.available}`}/>])}/><Button asChild variant="outline"><Link to="/staff/inventory">Open inventory</Link></Button></Panel>
  </div>;
}

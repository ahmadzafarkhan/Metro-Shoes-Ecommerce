import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import { useAuthUser } from "../../lib/session";
export function InventoryPage() {
  const state=useLoad(api.inventory);
  const [search,setSearch]=useState("");
  const [low,setLow]=useState(false);
  if (!state.data) return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const list=state.data.variants.filter(v=>(!low || v.available<=state.data!.threshold) && `${v.sku} ${v.name} ${v.colour}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-5"><PageTitle title="Live inventory" subtitle="Available stock = stock on hand − reserved stock." action={<Button asChild variant="outline"><Link to="/staff/inventory/history">Stock history & adjustments</Link></Button>}/><Notice error={state.error}/>
    <div className="grid gap-4 sm:grid-cols-3"><Panel title="Variants">{state.data.variants.length}</Panel><Panel title="Reserved units">{state.data.variants.reduce((n,v)=>n+v.stockReserved,0)}</Panel><Panel title="Low stock">{state.data.variants.filter(v=>v.available<=state.data!.threshold).length}</Panel></div>
    <div className="flex flex-wrap items-center gap-4"><Input className="max-w-md" placeholder="Search SKU, product or colour" value={search} onChange={e=>setSearch(e.target.value)}/><label className="text-sm"><input type="checkbox" checked={low} onChange={e=>setLow(e.target.checked)}/> Low-stock reorder report</label><Button variant="outline" onClick={state.reload}>Refresh</Button></div>
    <Table columns={["SKU","Product","Variant","On hand","Reserved","Available","Status"]} rows={list.map(v=>[v.sku,v.name,`${v.size} · ${v.colour}`,v.stockOnHand,v.stockReserved,v.available,<Status key={v.id} value={v.available<=state.data!.threshold?"Low stock":"In stock"}/>])}/>
  </div>;
}

export function StockHistoryPage() {
  const user=useAuthUser();
  const admin=user?.role===3;
  const canAdjust=admin || user?.staffFunction==="WarehouseDispatch";
  const inventory=useLoad(api.inventory);
  const [variant,setVariant]=useState("");
  const history=useLoad(()=>api.stockHistory(variant?Number(variant):undefined),variant);
  const [type,setType]=useState("SupplierDelivery");
  const [qty,setQty]=useState("1");
  const [reason,setReason]=useState("");
  const action=useAction(()=>{inventory.reload();history.reload()});
  return <div className="space-y-5"><PageTitle title="Stock movements & audit" subtitle="Record deliveries and authorized stock adjustments, and review the movement history."/><Notice error={inventory.error || history.error || action.error} message={action.message}/>
    {!inventory.data ? <LoadState loading={inventory.loading} error={inventory.error} retry={inventory.reload}/> : <Panel title={canAdjust?"Record a stock movement":"Stock movement filter"}>
      <form className="grid gap-4 lg:grid-cols-2" onSubmit={e=>{e.preventDefault();void action.run(()=>api.adjustStock({variantId:Number(variant),type,quantity:Number(qty),reason}),"Stock updated.");}}>
        <SelectField label="Variant SKU" value={variant} change={setVariant} options={[{value:"",label:"All / select SKU"},...inventory.data.variants.map(v=>({value:v.id,label:`${v.sku} · ${v.name}`}))]}/>
        {canAdjust && <><SelectField label="Movement" value={type} change={setType} options={admin?[{value:"SupplierDelivery",label:"Supplier delivery"},{value:"StoreSale",label:"POS sale"},{value:"Adjustment",label:"Manual adjustment"}]:[{value:"SupplierDelivery",label:"Supplier delivery"}]}/><LabelInput label="Quantity (+ or − for adjustment)" type="number" value={qty} change={setQty}/><LabelInput label="Reason / reference" value={reason} change={setReason}/><Button disabled={action.busy || !variant || !reason.trim()}>Save movement</Button></>}
      </form></Panel>}
    <Panel title="Stock history">{!history.data?<LoadState loading={history.loading} error={history.error} retry={history.reload}/>:<Table columns={["Date/time","SKU","Event","Qty","Reason","By","Order"]} rows={history.data.map(m=>[new Date(m.createdUtc).toLocaleString(),m.sku,m.type,m.quantity,m.reason,m.performedBy,m.relatedOrderNumber||"—"])}/>}</Panel>
  </div>;
}

import { useState } from "react";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import type { Promo, Settings } from "../../lib/types";

export function PromotionsPage(){
  const state=useLoad(api.promos);
  const [edit,setEdit]=useState<Promo|null>(null);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Promo codes" subtitle="Manage discount amount, dates, minimum spend and usage limits." action={<Button onClick={()=>setEdit(null)}>New promo</Button>}/><Notice error={state.error}/><Table columns={["Code","Discount","Valid until","Used / limit","Status","Action"]} rows={state.data.map(p=>[p.code,p.fixedAmountPkr? `Rs ${p.fixedAmountPkr.toFixed(2)}`:`${p.percentOff}%`,new Date(p.endUtc).toLocaleDateString(),`${p.timesUsed} / ${p.usageLimit||"∞"}`,<Status key={p.id} value={p.isActive?"Active":"Inactive"}/>,<Button key={p.id} variant="outline" size="sm" onClick={()=>setEdit(p)}>Edit</Button>])}/><PromoForm key={edit?.id??"new"} promo={edit} reload={state.reload}/></div>;
}
function PromoForm({promo,reload}:{promo:Promo|null;reload:()=>void}){
  const [form,setForm]=useState({code:promo?.code??"",type:promo?.fixedAmountPkr?"Fixed":"Percentage",amount:promo?.fixedAmountPkr??promo?.percentOff??10,minimumSpendPkr:promo?.minimumSpendPkr??0,startUtc:promo?.startUtc.slice(0,10)??new Date().toISOString().slice(0,10),endUtc:promo?.endUtc.slice(0,10)??"2027-12-31",usageLimit:promo?.usageLimit??100,perCustomerLimit:promo?.perCustomerLimit??1,isActive:promo?.isActive??true});
  const action=useAction(reload);
  return <Panel title={promo?"Edit promo code":"Create promo code"}><Notice error={action.error} message={action.message}/><form className="grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void action.run(()=>api.savePromo({...form,percentOff:form.type==="Percentage"?form.amount:0,fixedAmountPkr:form.type==="Fixed"?form.amount:null,startUtc:new Date(form.startUtc+"T00:00:00Z").toISOString(),endUtc:new Date(form.endUtc+"T23:59:59Z").toISOString()},promo?.id));}}>
    <LabelInput label="Code" value={form.code} change={v=>setForm({...form,code:v})}/><SelectField label="Discount type" value={form.type} change={v=>setForm({...form,type:v})} options={["Percentage","Fixed"]}/>
    <LabelInput label="Discount amount" type="number" min={1} step="0.01" value={form.amount} change={v=>setForm({...form,amount:Number(v)})}/><LabelInput label="Minimum spend PKR" type="number" min={0} value={form.minimumSpendPkr} change={v=>setForm({...form,minimumSpendPkr:Number(v)})}/>
    <LabelInput label="Start date" type="date" value={form.startUtc} change={v=>setForm({...form,startUtc:v})}/><LabelInput label="End date" type="date" value={form.endUtc} change={v=>setForm({...form,endUtc:v})}/>
    <LabelInput label="Total usage limit (0 = unlimited)" type="number" min={0} value={form.usageLimit} change={v=>setForm({...form,usageLimit:Number(v)})}/><LabelInput label="Per customer limit (0 = unlimited)" type="number" min={0} value={form.perCustomerLimit} change={v=>setForm({...form,perCustomerLimit:Number(v)})}/>
    <label><input type="checkbox" checked={form.isActive} onChange={e=>setForm({...form,isActive:e.target.checked})}/> Active</label><Button disabled={action.busy}>Save promo</Button>
  </form></Panel>;
}

export function SettingsPage(){
  const state=useLoad(api.adminSettings);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <><PageTitle title="Pricing & exchange settings" subtitle="Manage the configurable storefront business rules."/><Notice error={state.error}/><SettingsForm key={JSON.stringify(state.data)} settings={state.data} reload={state.reload}/></>;
}
function SettingsForm({settings,reload}:{settings:Settings;reload:()=>void}){
  const [form,setForm]=useState(settings);
  const action=useAction(reload);
  const field=(key: keyof Settings,label:string)=><LabelInput key={key} label={label} value={form[key]} type="number" step="0.01" min={0} change={v=>setForm({...form,[key]:Number(v)})}/>;
  return <form className="space-y-5" onSubmit={e=>{e.preventDefault();void action.run(()=>api.saveSettings(form),"Settings saved.");}}><Notice error={action.error} message={action.message}/><Panel title="Currency and tax"><div className="grid gap-4 sm:grid-cols-2">{field("exchangeRate","PKR per GBP")}{field("conversionMargin","Conversion margin (%)")}{field("pakistanTax","Pakistan tax (%)")}{field("ukTax","UK VAT (%)")}</div><p className="text-sm text-stone-600">Last updated {new Date(form.rateUpdatedUtc).toLocaleString()}. <a className="underline" href="https://www.exchangerate-api.com">Rates by ExchangeRate-API</a>.</p><Button type="button" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>api.refreshRate(),"Rate refreshed.")}>Refresh live exchange rate</Button></Panel>
    <Panel title="Order limits and discounts"><div className="grid gap-4 sm:grid-cols-2">{field("pkrMinimum","PKR minimum")}{field("pkrMaximum","PKR maximum")}{field("gbpMinimum","GBP minimum")}{field("gbpMaximum","GBP maximum")}{field("discountCap","Combined discount cap (%)")}{field("bundlePercent","Bundle discount (%)")}{field("silverThreshold","Silver tier spend PKR")}{field("goldThreshold","Gold tier spend PKR")}{field("silverPercent","Silver discount (%)")}{field("goldPercent","Gold discount (%)")}{field("lowStockThreshold","Low-stock threshold")}</div></Panel><Button disabled={action.busy}>Save settings</Button></form>;
}

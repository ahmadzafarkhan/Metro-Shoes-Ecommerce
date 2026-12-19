import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { session, useAuthUser } from "../lib/session";
import { Button } from "../components/ui/button";
import { CartSummary } from "../components/catalog/CartSummary";
import { EmptyState, LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, useAction, useLoad } from "../components/ui/feedback";
import type { Address } from "../lib/types";
export function CheckoutPage(){
  const user=useAuthUser();const currency=session.currency();const nav=useNavigate();
  const state=useLoad(async()=>{const [cart,account]=await Promise.all([api.lockRate(session.cartKey(),currency),api.account()]);return {cart,account}});
  const [addressId,setAddressId]=useState("");const [form,setForm]=useState({line1:"",city:"",provinceOrPostcode:""});const [payment,setPayment]=useState("Card");const [save,setSave]=useState(false);const action=useAction();
  const country=currency==="GBP"?"United Kingdom":"Pakistan";
  if(!user?.emailVerified)return <EmptyState title="Verify your email" message="Verify your email before placing your first order." link="/verify-email" linkText="Verify email"/>;
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  const {cart,account}=state.data;
  if(!cart.lines.length)return <EmptyState title="Your cart is empty" message="Add products before you check out." link="/shop" linkText="Continue shopping"/>;
  const saved=account.addresses.filter(a=>a.country===country);
  function choose(id:string){setAddressId(id);const a=saved.find(v=>String(v.id)===id);if(a)setForm({line1:a.line1,city:a.city,provinceOrPostcode:a.provinceOrPostcode});else setForm({line1:"",city:"",provinceOrPostcode:""})}
  async function checkout(){const address=`${form.line1}, ${form.city}, ${form.provinceOrPostcode}, ${country}`;if(currency==="GBP"&&!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(form.provinceOrPostcode.trim()))throw Error("Enter a valid UK postcode.");if(save&&!addressId)await api.saveAddress({label:"Checkout",...form,country} as Omit<Address,"id">);const order=await api.checkout(session.cartKey(),{email:user!.email,deliveryAddress:address,country,currency,paymentMethod:payment});session.cacheCart({...cart,lines:[],total:0});nav(`/order-confirmation/${order.orderNumber}`);}
  return <div className="space-y-5"><PageTitle title="Checkout" subtitle={`Delivery destination ${country} · ${currency}${currency==="GBP"?" · Exchange rate locked for 30 minutes":""}`}/><Notice error={state.error||action.error}/><div className="grid gap-6 lg:grid-cols-[1fr_350px]">
    <form id="checkout-form" className="space-y-5" onSubmit={e=>{e.preventDefault();void action.run(checkout,"Order placed.");}}>
      <Panel title="Delivery address">{saved.length>0&&<SelectField label="Saved address" value={addressId} change={choose} options={[{value:"",label:"Enter a new address"},...saved.map(a=>({value:a.id,label:`${a.label} · ${a.line1}`}))]}/>}<p className="text-sm text-stone-600">{user.fullName} · {user.mobile}</p><LabelInput label="Street address" value={form.line1} change={v=>setForm({...form,line1:v})}/><LabelInput label="City" value={form.city} change={v=>setForm({...form,city:v})}/><LabelInput label={currency==="GBP"?"Postcode":"Province"} value={form.provinceOrPostcode} change={v=>setForm({...form,provinceOrPostcode:v})}/><SelectField label="Country" value={country} change={v=>{session.setCurrency(v==="United Kingdom"?"GBP":"PKR");window.location.reload()}} options={["Pakistan","United Kingdom"]}/><label className="text-sm"><input type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)}/> Save this address</label></Panel>
      <Panel title="Payment method"><label className="flex gap-2"><input type="radio" checked={payment==="Card"} onChange={()=>setPayment("Card")}/> Test card payment (sandbox simulation)</label>{currency==="PKR"&&<><label className="flex gap-2"><input type="radio" checked={payment==="Cash on delivery"} onChange={()=>setPayment("Cash on delivery")} disabled={cart.goodsTotal>50000}/> Cash on delivery (+ Rs 100.00, up to Rs 50,000)</label><label className="flex gap-2"><input type="radio" checked={payment==="Bank transfer"} onChange={()=>setPayment("Bank transfer")}/> Bank transfer (payment due within 48 hours)</label></>}<p className="text-xs text-stone-500">The assessment uses a simulated card token without collecting card details.</p></Panel>
      {cart.promoError&&<Notice error={cart.promoError}/>}<Button type="submit" className="w-full" disabled={action.busy||!!cart.promoError}>{action.busy?"Placing order…":"Place order"}</Button>
    </form><CartSummary cart={cart} cod={payment==="Cash on delivery"}><Button asChild variant="outline" className="w-full"><Link to="/cart">Return to cart</Link></Button></CartSummary>
  </div></div>;
}

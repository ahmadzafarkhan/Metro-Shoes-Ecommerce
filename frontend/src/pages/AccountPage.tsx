import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, useAction, useLoad } from "../components/ui/feedback";
import { api } from "../lib/api";
import { session } from "../lib/session";
import type { AccountData, Address } from "../lib/types";

export function AccountPage(){
  const state=useLoad(api.account);
  const nav=useNavigate();
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <AccountForm data={state.data} reload={state.reload} logout={async()=>{try{await api.logout()}catch{}session.clear();nav("/login",{replace:true})}}/>;
}
function AccountForm({data,reload,logout}:{data:AccountData;reload:()=>void;logout:()=>Promise<void>}){
  const u=data.user;const [profile,setProfile]=useState({fullName:u.fullName,mobile:u.mobile,region:u.region});
  const [address,setAddress]=useState<Address|null>(null);const action=useAction(reload);
  return <div className="space-y-5"><PageTitle title={`Hello, ${u.fullName.split(" ")[0]}`} subtitle="Manage your profile, saved delivery addresses and orders." action={<Button variant="outline" onClick={()=>void logout()}>Sign out</Button>}/>
    {!u.emailVerified&&<Notice error="Email verification is required before checkout."/>}{!u.emailVerified&&<Button asChild><Link to="/verify-email">Verify email</Link></Button>}
    <div className="grid gap-4 sm:grid-cols-3">{[["Order history","/orders"],["Order tracking","/track"],["Wishlist","/wishlist"]].map(([l,to])=><Panel key={to} title={l}><Button asChild variant="outline"><Link to={to}>Open</Link></Button></Panel>)}</div>
    <div className="grid gap-5 lg:grid-cols-2"><Panel title="Profile details"><Notice error={action.error} message={action.message}/><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action.run(async()=>{session.save(await api.profile(profile));},"Profile updated.");}}><p className="text-sm">{u.email}</p><LabelInput label="Full name" value={profile.fullName} change={v=>setProfile({...profile,fullName:v})}/><SelectField label="Region" value={profile.region} change={v=>setProfile({...profile,region:v})} options={["Pakistan","United Kingdom"]}/><LabelInput label="Mobile" value={profile.mobile} change={v=>setProfile({...profile,mobile:v})}/><Button disabled={action.busy}>Save profile</Button></form></Panel>
    <Panel title={`Delivery addresses (${data.addresses.length}/5)`}>{data.addresses.map(a=><div key={a.id} className="space-y-2 border-b pb-3"><b>{a.label}</b><p className="text-sm text-stone-600">{a.line1}, {a.city}, {a.provinceOrPostcode}, {a.country}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={()=>setAddress(a)}>Edit</Button><Button variant="outline" size="sm" disabled={action.busy} onClick={()=>void action.run(()=>api.deleteAddress(a.id),"Address removed.")}>Remove</Button></div></div>)}<AddressForm key={address?.id??"new"} address={address} reload={()=>{reload();setAddress(null)}} disabled={!address&&data.addresses.length>=5} defaultCountry={u.region}/>{address&&<Button variant="outline" onClick={()=>setAddress(null)}>Add another address</Button>}</Panel></div>
    <Panel title="Notifications"><p className="text-xs text-stone-500">Local assessment inbox for email and SMS status notices.</p><Button variant="outline" size="sm" onClick={()=>void action.run(api.readNotifications)}>Mark all as read</Button>{data.notifications.length===0?<p className="text-sm text-stone-600">No notifications yet.</p>:data.notifications.map(n=><div key={n.id} className={`border-b pb-3 text-sm ${n.isRead?"text-stone-500":"text-ink"}`}><b>{n.subject}</b><p>{n.message}</p><p className="text-xs">{n.channel} · {new Date(n.createdUtc).toLocaleString()}</p></div>)}</Panel>
  </div>;
}
function AddressForm({address,reload,disabled,defaultCountry}:{address:Address|null;reload:()=>void;disabled:boolean;defaultCountry:string}){
  const [f,setF]=useState({label:address?.label??"Home",line1:address?.line1??"",city:address?.city??"",provinceOrPostcode:address?.provinceOrPostcode??"",country:address?.country??defaultCountry});const action=useAction(reload);
  return <form className="space-y-3" onSubmit={e=>{e.preventDefault();void action.run(()=>api.saveAddress(f,address?.id),"Address saved.");}}><Notice error={action.error} message={action.message}/><LabelInput label="Label" value={f.label} change={v=>setF({...f,label:v})}/><LabelInput label="Street" value={f.line1} change={v=>setF({...f,line1:v})}/><LabelInput label="City" value={f.city} change={v=>setF({...f,city:v})}/><SelectField label="Country" value={f.country} change={v=>setF({...f,country:v})} options={["Pakistan","United Kingdom"]}/><LabelInput label={f.country==="Pakistan"?"Province":"Postcode"} value={f.provinceOrPostcode} change={v=>setF({...f,provinceOrPostcode:v})}/><Button disabled={action.busy||disabled}>{address?"Save changes":"Add address"}</Button></form>;
}

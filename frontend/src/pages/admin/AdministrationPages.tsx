import { useState } from "react";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import { ReportsView } from "../../components/backoffice/ReportsView";
import type { AdminUser } from "../../lib/types";
import { useAuthUser } from "../../lib/session";

const roles=[{value:1,label:"1 · Customer"},{value:2,label:"2 · Staff"},{value:3,label:"3 · Admin"}];
const functions=[{value:1,label:"Order Handler"},{value:2,label:"Warehouse / Dispatch"}];
export function UsersPage(){
  const state=useLoad(api.users);
  const current=useAuthUser();
  const [selected,setSelected]=useState<AdminUser|null>(null);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Users & roles" subtitle="Customers, staff and administrators are separated by enforced role permissions."/><Notice error={state.error}/><Table columns={["Name","Email","Role","Responsibility","Status","Action"]} rows={state.data.map(u=>[u.fullName,u.email,`${u.role} · ${u.roleName}`,u.staffFunction===1?"Order Handler":u.staffFunction===2?"Warehouse / Dispatch":"—",<Status key={u.id} value={u.isActive?"Active":"Inactive"}/>,<Button key={u.id} disabled={u.id===current?.id} variant="outline" size="sm" onClick={()=>setSelected(u)}>Manage</Button>])}/>
    <div className="grid gap-5 lg:grid-cols-2"><StaffCreateForm reload={state.reload}/>{selected?<RoleForm key={selected.id} user={selected} reload={state.reload}/>:<Panel title="Role permissions"><p className="text-sm leading-7">Customer: storefront, own account, cart and orders.<br/>Order Handler: confirmations, amendments and cancellations.<br/>Warehouse / Dispatch: picking, courier updates, stock receipts and returns.<br/>Admin: every staff action plus catalogue, promotions, rates, users, reports and diagnostics.</p></Panel>}</div></div>;
}
function StaffCreateForm({reload}:{reload:()=>void}){
  const [f,setF]=useState({fullName:"",email:"",mobile:"+923",password:"",role:2,staffFunction:1});
  const action=useAction(reload);
  return <Panel title="Create staff or admin"><Notice error={action.error} message={action.message}/><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action.run(()=>api.createStaff({...f,staffFunction:f.role===2?f.staffFunction:null}),"Staff account created.");}}>
    <LabelInput label="Full name" value={f.fullName} change={v=>setF({...f,fullName:v})}/><LabelInput label="Email" type="email" value={f.email} change={v=>setF({...f,email:v})}/><LabelInput label="Pakistan mobile" value={f.mobile} change={v=>setF({...f,mobile:v})}/><LabelInput label="Password" type="password" value={f.password} change={v=>setF({...f,password:v})}/>
    <SelectField label="Role" value={f.role} change={v=>setF({...f,role:Number(v)})} options={roles.slice(1)}/>{f.role===2&&<SelectField label="Staff responsibility" value={f.staffFunction} change={v=>setF({...f,staffFunction:Number(v)})} options={functions}/>}<Button disabled={action.busy}>Create account</Button>
  </form></Panel>;
}
function RoleForm({user,reload}:{user:AdminUser;reload:()=>void}){
  const [f,setF]=useState({role:Number(user.role),staffFunction:Number(user.staffFunction??1),isActive:user.isActive});
  const action=useAction(reload);
  return <Panel title={`Manage ${user.fullName}`}><Notice error={action.error} message={action.message}/><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action.run(()=>api.changeRole(user.id,{role:f.role,staffFunction:f.role===2?f.staffFunction:null,isActive:f.isActive}),"Role updated.");}}><SelectField label="Role" value={f.role} change={v=>setF({...f,role:Number(v)})} options={roles}/>{f.role===2&&<SelectField label="Staff responsibility" value={f.staffFunction} change={v=>setF({...f,staffFunction:Number(v)})} options={functions}/>}<label className="block"><input type="checkbox" checked={f.isActive} onChange={e=>setF({...f,isActive:e.target.checked})}/> Active account</label><Button disabled={action.busy}>Save permissions</Button></form></Panel>;
}

export function SalesReportsPage(){
  const state=useLoad(api.report);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Sales & operational reports" subtitle="Daily and weekly sales, best sellers, category breakdown and order processing performance." action={<Button variant="outline" onClick={()=>window.print()}>Print report</Button>}/><Notice error={state.error}/><ReportsView report={state.data}/></div>;
}
export function DiagnosticsPage(){
  const state=useLoad(api.diagnostics);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="System logs & resilience" subtitle="Diagnostic errors recorded in SQL Server. Local fallback logs are used during database failures." action={<Button variant="outline" onClick={state.reload}>Refresh log</Button>}/><Notice error={state.error}/><Table columns={["Time","Request path","Message"]} rows={state.data.map(d=>[new Date(d.createdUtc).toLocaleString(),d.path,d.message])} empty="No diagnostic errors recorded."/></div>;
}

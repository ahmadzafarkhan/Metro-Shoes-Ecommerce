import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { LabelInput, LoadState, Notice, PageTitle, Panel, SelectField, Status, Table, useAction, useLoad } from "../../components/ui/feedback";
import { ProductVisual } from "../../components/catalog/ProductVisual";
import type { Category, Product, Variant } from "../../lib/types";
import { money } from "../../lib/utils";

export function AdminCataloguePage() {
  const state=useLoad(api.adminProducts);
  const [search,setSearch]=useState("");
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Catalogue management" subtitle="Create, edit, hide or discontinue catalogue products." action={<Button asChild><Link to="/admin/catalogue/new">Add product</Link></Button>}/><Notice error={state.error}/><Input className="max-w-lg" placeholder="Search product, code or category" value={search} onChange={e=>setSearch(e.target.value)}/><Table columns={["Code","Product","Category","Price","Status","Action"]} rows={state.data.filter(p=>`${p.name} ${p.productCode} ${p.category}`.toLowerCase().includes(search.toLowerCase())).map(p=>[p.productCode,<div key={p.id} className="flex items-center gap-2"><ProductVisual imageKey={p.imageKey} className="h-12 w-12"/><span>{p.name}</span></div>,p.category,money(p.salePricePkr??p.pricePkr),<Status key={p.id} value={p.isDiscontinued?"Discontinued":p.isActive?"Active":"Hidden"}/>,<Button key={p.id} asChild size="sm" variant="outline"><Link to={`/admin/catalogue/${p.id}`}>Edit</Link></Button>])}/><Button asChild variant="outline"><Link to="/admin/categories">Manage categories</Link></Button></div>;
}

export function AdminProductPage() {
  const {id="new"}=useParams();
  const state=useLoad(async()=>{const categories=await api.adminCategories();const product=id==="new"?null:await api.adminProduct(Number(id));return {categories,product}},id);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <ProductEditor key={id} product={state.data.product} categories={state.data.categories} reload={state.reload}/>;
}
function ProductEditor({product,categories,reload}:{product:Product|null;categories:Category[];reload:()=>void}) {
  const nav=useNavigate();
  const [form,setForm]=useState({categoryId:product?.categoryId??categories[0]?.id??0,name:product?.name??"",productCode:product?.productCode??"",subCategory:product?.subCategory??"",description:product?.description??"",pricePkr:product?.pricePkr??0,salePricePkr:product?.salePricePkr?.toString()??"",imageKey:product?.imageKey??"heels",isActive:product?.isActive??true,isDiscontinued:product?.isDiscontinued??false});
  const action=useAction(reload);
  return <div className="space-y-5"><PageTitle title={product?"Edit product and variants":"Create product"} subtitle="Manage catalogue content and variant information." action={<Button asChild variant="outline"><Link to="/admin/catalogue">Catalogue</Link></Button>}/><Notice error={action.error} message={action.message}/>
    <div className="grid gap-5 lg:grid-cols-[280px_1fr]"><Panel title="Product image"><ProductVisual imageKey={form.imageKey} className="aspect-square"/><SelectField label="Catalogue image" value={form.imageKey} change={v=>setForm({...form,imageKey:v})} options={["heels","tote","scarf","boots","clutch","sneakers"]}/></Panel>
    <Panel title="Product details"><form className="grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void action.run(async()=>{const saved=await api.saveProduct({...form,salePricePkr:form.salePricePkr?Number(form.salePricePkr):null},product?.id);if(!product)nav(`/admin/catalogue/${saved.id}`,{replace:true})},"Product saved.");}}>
      <LabelInput label="Product name" value={form.name} change={v=>setForm({...form,name:v})}/><LabelInput label="Product code" value={form.productCode} change={v=>setForm({...form,productCode:v})}/>
      <SelectField label="Category" value={form.categoryId} change={v=>setForm({...form,categoryId:Number(v)})} options={categories.map(c=>({value:c.id,label:c.name}))}/><LabelInput label="Sub-category" value={form.subCategory} change={v=>setForm({...form,subCategory:v})}/>
      <LabelInput label="Base price (PKR)" type="number" min={1} step="0.01" value={form.pricePkr} change={v=>setForm({...form,pricePkr:Number(v)})}/><LabelInput label="Sale price (optional)" type="number" min={1} step="0.01" value={form.salePricePkr} change={v=>setForm({...form,salePricePkr:v})} required={false}/>
      <label className="text-sm sm:col-span-2">Description<textarea className="mt-1 w-full rounded border p-2" rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <SelectField label="Visibility" value={form.isDiscontinued?"Discontinued":form.isActive?"Active":"Hidden"} change={v=>setForm({...form,isActive:v==="Active",isDiscontinued:v==="Discontinued"})} options={["Active","Hidden","Discontinued"]}/>
      <Button disabled={action.busy} className="self-end">Save product</Button>
    </form></Panel></div>
    {product&&<Panel title="Variants / SKU stock records"><Table columns={["SKU","Size","Colour","On hand","Reserved","Status"]} rows={product.variants.map(v=>[v.sku,v.size,v.colour,v.stockOnHand,v.stockReserved,<Status key={v.id} value={v.isActive?"Active":"Hidden"}/>])}/><div className="grid gap-4 xl:grid-cols-2">{product.variants.map(v=><VariantEditor key={v.id} productId={product.id} variant={v} reload={reload}/>)}<VariantEditor productId={product.id} reload={reload}/></div></Panel>}
  </div>;
}
function VariantEditor({productId,variant,reload}:{productId:number;variant?:Variant;reload:()=>void}) {
  const [f,setF]=useState({sku:variant?.sku??"",size:variant?.size??"",colour:variant?.colour??"",material:variant?.material??"",stockOnHand:variant?.stockOnHand??0,isActive:variant?.isActive??true});
  const action=useAction(reload);
  return <Panel title={variant?`Edit ${variant.sku}`:"Add variant"}><Notice error={action.error} message={action.message}/><form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void action.run(()=>api.saveVariant(productId,f,variant?.id),"Variant saved.");}}>
    <LabelInput label="Unique SKU" value={f.sku} change={v=>setF({...f,sku:v})}/><LabelInput label="Size" value={f.size} change={v=>setF({...f,size:v})} required={false}/>
    <LabelInput label="Colour" value={f.colour} change={v=>setF({...f,colour:v})}/><LabelInput label="Material" value={f.material} change={v=>setF({...f,material:v})} required={false}/>
    <LabelInput label="Stock on hand" value={f.stockOnHand} type="number" min={0} change={v=>setF({...f,stockOnHand:Number(v)})}/><label className="self-end text-sm"><input type="checkbox" checked={f.isActive} onChange={e=>setF({...f,isActive:e.target.checked})}/> Active</label>
    <Button disabled={action.busy} className="sm:col-span-2">Save variant</Button>
  </form></Panel>;
}

export function CategoriesPage(){
  const state=useLoad(api.adminCategories);
  const [editing,setEditing]=useState<Category|null>(null);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Categories" subtitle="Manage the online catalogue categories and visibility."/><Notice error={state.error}/><Table columns={["Name","Slug","Status","Action"]} rows={state.data.map(c=>[c.name,c.slug,<Status key={c.id} value={c.isActive?"Active":"Hidden"}/>,<Button key={c.id} size="sm" variant="outline" onClick={()=>setEditing(c)}>Edit</Button>])}/><CategoryForm key={editing?.id??"new"} category={editing} reload={state.reload}/><Button variant="outline" onClick={()=>setEditing(null)}>New category</Button></div>;
}
function CategoryForm({category,reload}:{category:Category|null;reload:()=>void}){
  const [form,setForm]=useState({name:category?.name??"",slug:category?.slug??"",isActive:category?.isActive??true});
  const action=useAction(reload);
  return <Panel title={category?"Edit category":"Create category"}><Notice error={action.error} message={action.message}/><form className="grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void action.run(()=>api.saveCategory(form,category?.id));}}><LabelInput label="Name" value={form.name} change={v=>setForm({...form,name:v})}/><LabelInput label="Slug" value={form.slug} change={v=>setForm({...form,slug:v})}/><label><input type="checkbox" checked={form.isActive} onChange={e=>setForm({...form,isActive:e.target.checked})}/> Active</label><Button disabled={action.busy}>Save category</Button></form></Panel>;
}

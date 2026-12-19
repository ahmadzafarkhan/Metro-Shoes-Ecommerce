import { useSearchParams } from "react-router-dom";
import { ProductCard } from "../components/catalog/ProductCard";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { LoadState, Notice, SelectField, useLoad } from "../components/ui/feedback";
import { api } from "../lib/api";
import { session } from "../lib/session";

export function ShopPage(){
  const [params,setParams]=useSearchParams();
  const currency=session.currency();
  const catalogue=useLoad(async()=>{const [products,categories,settings]=await Promise.all([api.products(),api.categories(),api.settings()]);return {products,categories,settings};});
  const category=params.get("category")||"";
  const filter=(key:string,value:string)=>setParams(previous=>{const next=new URLSearchParams(previous);if(value)next.set(key,value);else next.delete(key);if(key==="category")next.delete("subCategory");return next;});
  const query=new URLSearchParams(params);
  const settings=catalogue.data?.settings;
  for(const key of ["minPrice","maxPrice"]){const value=query.get(key);if(value&&currency==="GBP"&&settings)query.set(key,String(Number(value)*settings.exchangeRate/(1+settings.conversionMargin/100)));}
  const results=useLoad(()=>api.products(`?${query}`),query.toString());
  if(!catalogue.data)return <LoadState loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}/>;
  const products=catalogue.data.products.filter(p=>!category||p.categorySlug===category);
  const options=(values:string[])=>[{value:"",label:"All"},...Array.from(new Set(values)).sort().map(value=>({value,label:value}))];
  const title=params.get("sale")==="true"?"Sale":catalogue.data.categories.find(c=>c.slug===category)?.name||"All styles";
  return <><p className="text-xs text-stone-500">Home / Shop</p><div className="mt-5"><h1 className="text-4xl">{title}</h1><p className="mt-2 text-sm text-stone-600">Shoes, handbags and accessories with live availability.</p></div>
    <div className="mt-8 grid gap-4 border-y py-4 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm font-medium">Search<Input className="mt-1" placeholder="Search styles" value={params.get("search")||""} onChange={e=>filter("search",e.target.value)}/></label>
      <SelectField label="Category" value={category} change={v=>filter("category",v)} options={[{value:"",label:"All categories"},...catalogue.data.categories.map(c=>({value:c.slug,label:c.name}))]}/>
      <SelectField label="Subcategory" value={params.get("subCategory")||""} change={v=>filter("subCategory",v)} options={options(products.map(p=>p.subCategory))}/>
      <SelectField label="Colour" value={params.get("colour")||""} change={v=>filter("colour",v)} options={options(products.flatMap(p=>p.variants.map(v=>v.colour)))}/>
      <SelectField label="Size" value={params.get("size")||""} change={v=>filter("size",v)} options={options(products.flatMap(p=>p.variants.map(v=>v.size)))}/>
      {([['minPrice','Minimum price'],['maxPrice','Maximum price']] as const).map(([key,label])=><label key={key} className="text-sm font-medium">{label} ({currency})<Input type="number" min="0" className="mt-1" value={params.get(key)||""} onChange={e=>filter(key,e.target.value)}/></label>)}
      <SelectField label="Sort" value={params.get("sort")||""} change={v=>filter("sort",v)} options={[{value:"",label:"Newest"},{value:"price-asc",label:"Price: low to high"},{value:"price-desc",label:"Price: high to low"},{value:"best-selling",label:"Best selling"}]}/>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={params.get("inStockOnly")==="true"} onChange={e=>filter("inStockOnly",e.target.checked?"true":"")}/> In stock only</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={params.get("sale")==="true"} onChange={e=>filter("sale",e.target.checked?"true":"")}/> Sale only</label><Button variant="outline" onClick={()=>setParams({})}>Clear filters</Button>
    </div><Notice error={results.error} retry={results.error?results.reload:undefined}/>{results.loading?<p className="py-12 text-center">Loading collection…</p>:results.data?.length?<div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-9 md:grid-cols-3">{results.data.map(p=><ProductCard key={p.id} product={p} currency={currency} rate={settings?.exchangeRate} margin={settings?.conversionMargin}/>)}</div>:<div className="py-16 text-center"><h2 className="text-2xl">No styles found</h2><p className="mt-2 text-stone-600">Try a different search or filter.</p></div>}</>;
}

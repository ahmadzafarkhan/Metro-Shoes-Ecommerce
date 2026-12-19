import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ProductVisual } from "../components/catalog/ProductVisual";
import { Button } from "../components/ui/button";
import { LoadState, Notice, useAction, useLoad } from "../components/ui/feedback";
import { api } from "../lib/api";
import { session, useAuthUser } from "../lib/session";
import { money } from "../lib/utils";

export function ProductPage(){const {id=""}=useParams();return <ProductDetail key={id} id={id}/>;}
function ProductDetail({id}:{id:string}){
  const state=useLoad(async()=>{const [product,settings]=await Promise.all([api.product(id),api.settings()]);return {product,settings};},id);
  const [variantId,setVariantId]=useState<number>();const [quantity,setQuantity]=useState(1);
  const user=useAuthUser();const action=useAction();const currency=session.currency();
  if(!state.data)return <div><LoadState loading={state.loading} error={state.error} retry={state.reload}/><Link to="/shop" className="text-wine underline">Return to shop</Link></div>;
  const {product,settings}=state.data;
  const variant=product.variants.find(v=>v.id===variantId)||product.variants.find(v=>v.availableStock>0);
  const displayPrice=(p:number)=>money(currency==="GBP"?p/settings.exchangeRate*(1+settings.conversionMargin/100):p,currency);
  return <><p className="text-xs text-stone-500"><Link to="/shop">Shop</Link> / {product.category} / {product.name}</p><div className="mt-6 grid gap-10 md:grid-cols-2"><ProductVisual imageKey={product.imageKey} className="aspect-square"/><section>
    <p className="text-xs uppercase tracking-[.15em] text-stone-500">{product.category} · {product.subCategory}</p><h1 className="mt-2 text-4xl">{product.name}</h1><div className="mt-4 flex gap-3"><strong className="text-xl text-wine">{displayPrice(product.salePricePkr??product.pricePkr)}</strong>{product.salePricePkr!=null&&<s className="text-stone-400">{displayPrice(product.pricePkr)}</s>}</div><p className="mt-6 leading-7 text-stone-700">{product.description}</p>{product.categorySlug==="shoes"&&<Link to="/size-guide" className="mt-3 block text-sm font-semibold text-wine underline">View shoe size guide</Link>}
    <fieldset className="mt-8"><legend className="text-sm font-bold">Choose a size and colour</legend><div className="mt-3 flex flex-wrap gap-2">{product.variants.map(v=><button key={v.id} disabled={v.availableStock<=0} onClick={()=>{setVariantId(v.id);setQuantity(1);}} className={`rounded-sm border px-4 py-3 text-sm ${variant?.id===v.id?"border-wine bg-[#f9f2e8] text-wine":""} disabled:opacity-40`}>{v.size} · {v.colour}</button>)}</div></fieldset>
    <p className="mt-4 text-sm text-stone-600">{variant?`${variant.availableStock} available · ${variant.material||""}`:"Out of stock"}</p>{variant&&<label className="mt-3 block text-sm">Quantity <input aria-label="Quantity" type="number" min={1} max={Math.min(5,variant.availableStock)} value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(5,variant.availableStock,Number(e.target.value)||1)))} className="ml-3 w-20 rounded border p-2"/></label>}
    <Button className="mt-5 w-full" size="lg" disabled={!variant||action.busy} onClick={()=>variant&&void action.run(async()=>{session.cacheCart(await api.addCart(session.cartKey(),variant.id,quantity,currency));},"Added to your cart.")}>Add to bag</Button>
    {user?.role===1?<Button className="mt-2 w-full" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>api.saveWishlist(product.id),"Saved to your wishlist.")}>Save to wishlist</Button>:<Button asChild className="mt-2 w-full" variant="outline"><Link to="/login">Sign in to save to wishlist</Link></Button>}
    <div className="mt-3"><Notice error={action.error} message={action.message}/>{action.message&&<Link to="/cart" className="text-sm text-wine underline">View cart</Link>}</div>
  </section></div></>;
}

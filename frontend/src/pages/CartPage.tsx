import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ProductVisual } from "../components/catalog/ProductVisual";
import { CartSummary } from "../components/catalog/CartSummary";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { EmptyState, Notice, PageTitle, errorMessage } from "../components/ui/feedback";
import { api } from "../lib/api";
import { session } from "../lib/session";
import type { Cart } from "../lib/types";
import { money } from "../lib/utils";
export function CartPage() {
  const currency=session.currency();
  const [cart,setCart]=useState<Cart>();const [code,setCode]=useState("");const [error,setError]=useState("");const [offline,setOffline]=useState(false);const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);
  function store(next:Cart){setCart(next);session.cacheCart(next);}
  async function load(){setLoading(true);setError("");try{store(await api.cart(session.cartKey(),currency));setOffline(false)}catch(e){const cached=session.cachedCart<Cart>();if(cached?.currency===currency&&Array.isArray(cached.lines))setCart(cached);else setCart(undefined);setError(errorMessage(e));setOffline(true)}finally{setLoading(false)}}
  useEffect(()=>{void load()},[currency]);
  async function update(fn:()=>Promise<Cart>){setBusy(true);setError("");try{store(await fn())}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
  if(loading&&!cart)return <p className="py-12 text-center">Loading cart…</p>;
  if(!cart)return <div className="space-y-4"><PageTitle title="Your cart"/><Notice error={error||"Cart unavailable."} retry={()=>void load()}/><Button asChild><Link to="/shop">Continue shopping</Link></Button></div>;
  return <div className="space-y-5"><PageTitle title={`Your cart (${cart.lines.reduce((s,l)=>s+l.quantity,0)} items)`} subtitle="Review your items and discounts before checkout."/><Notice error={error} retry={offline?()=>void load():undefined}/>{offline&&<Notice message="Showing your last saved cart. Reconnect before changing items or checking out."/>}{cart.messages?.map(m=><Notice key={m} message={m}/>)}{cart.promoError&&<Notice error={cart.promoError}/>}
    {!cart.lines.length?<EmptyState title="Your bag is empty" message="Find your next favourite style." link="/shop" linkText="Continue shopping"/>:<div className="grid gap-8 lg:grid-cols-[1fr_350px]"><section>{cart.lines.map(l=><div key={l.variantId} className="grid grid-cols-[82px_1fr] gap-4 border-b py-4 sm:grid-cols-[100px_1fr_auto]"><ProductVisual imageKey={l.imageKey} className="aspect-square"/><div><h2 className="font-semibold">{l.name}</h2><p className="text-xs text-stone-500">{l.colour} · {l.size}</p><div className="mt-3 flex items-center gap-2"><Button size="sm" variant="outline" disabled={busy||offline||l.quantity<=1} onClick={()=>void update(()=>api.updateCart(session.cartKey(),l.variantId,l.quantity-1,currency))}>−</Button><span>{l.quantity}</span><Button size="sm" variant="outline" disabled={busy||offline||l.quantity>=Math.min(5,l.availableStock)} onClick={()=>void update(()=>api.updateCart(session.cartKey(),l.variantId,l.quantity+1,currency))}>+</Button><button disabled={offline||busy} className="ml-2 text-xs text-wine underline" onClick={()=>void update(()=>api.removeCart(session.cartKey(),l.variantId,currency))}>Remove</button></div><p className="mt-2 text-xs text-stone-500">Max {Math.min(5,l.availableStock)} available</p></div><strong className="text-sm">{money(l.unitPrice*l.quantity,currency)}</strong></div>)}<p className="mt-4 text-xs text-stone-500">Adding items to a cart does not reserve stock.</p></section><CartSummary cart={cart}><div className="flex gap-2"><Input aria-label="Promo code" placeholder="Promo code" value={code} onChange={e=>setCode(e.target.value)}/><Button variant="outline" disabled={offline||busy} onClick={()=>void update(()=>api.promo(session.cartKey(),code,currency))}>Apply</Button></div>{cart.promoError&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>{setCode("");void update(()=>api.promo(session.cartKey(),"",currency))}}>Clear invalid code</Button>}{!offline&&!cart.promoError?<Button asChild className="w-full"><Link to="/checkout">Proceed to checkout</Link></Button>:<Button disabled className="w-full">Proceed to checkout</Button>}<Button asChild variant="outline" className="w-full"><Link to="/shop">Continue shopping</Link></Button></CartSummary></div>}
  </div>;
}

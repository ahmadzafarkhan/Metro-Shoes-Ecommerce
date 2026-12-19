import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { ProductCard } from "../components/catalog/ProductCard";
import { EmptyState, LoadState, Notice, PageTitle, useAction, useLoad } from "../components/ui/feedback";
import { session } from "../lib/session";
export function WishlistPage(){
  const state=useLoad(async()=>{const [products,settings]=await Promise.all([api.wishlist(),api.settings()]);return {products,settings}});
  const action=useAction(state.reload);
  if(!state.data)return <LoadState loading={state.loading} error={state.error} retry={state.reload}/>;
  return <div className="space-y-5"><PageTitle title="Your wishlist" subtitle="Keep styles you love together."/><Notice error={state.error||action.error} message={action.message}/>{state.data.products.length?<div className="grid grid-cols-2 gap-5 md:grid-cols-3">{state.data.products.map(p=><div className="space-y-3" key={p.id}><ProductCard product={p} currency={session.currency()} rate={state.data!.settings.exchangeRate} margin={state.data!.settings.conversionMargin}/><Button variant="outline" className="w-full" disabled={action.busy} onClick={()=>void action.run(()=>api.removeWishlist(p.id),"Removed from wishlist.")}>Remove</Button></div>)}</div>:<EmptyState title="Your wishlist is empty" message="Save favourite products as you browse." link="/shop" linkText="Explore collection"/>}<Link className="text-sm text-wine underline" to="/shop">Continue shopping</Link></div>;
}

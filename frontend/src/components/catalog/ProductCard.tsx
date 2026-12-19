import { Link } from "react-router-dom";
import type { Product } from "../../lib/types";
import { money } from "../../lib/utils";
import { ProductVisual } from "./ProductVisual";

export function ProductCard({product,currency="PKR",rate=375,margin=2}:{product:Product;currency?:string;rate?:number;margin?:number}){
  const price=product.salePricePkr??product.pricePkr;
  const display=(p:number)=>money(currency==="GBP"?p/rate*(1+margin/100):p,currency);
  const stock=Math.max(0,...product.variants.map(v=>v.availableStock));
  return <Link to={`/products/${product.id}`} className="group block">
    <div className="relative overflow-hidden"><ProductVisual imageKey={product.imageKey} className="aspect-square transition duration-300 group-hover:scale-105"/>{product.salePricePkr!=null&&<span className="absolute left-2 top-2 bg-wine px-2 py-1 text-xs font-semibold text-white">Sale</span>}</div>
    <p className="mt-3 text-xs uppercase tracking-[.14em] text-stone-500">{product.category} · {product.subCategory}</p><h3 className="mt-1 font-display text-lg">{product.name}</h3>
    <div className="mt-1 flex items-center gap-2"><strong className="text-sm text-wine">{display(price)}</strong>{product.salePricePkr!=null&&<s className="text-xs text-stone-400">{display(product.pricePkr)}</s>}</div>
    <p className={`mt-1 text-xs ${stock<=5?"text-amber-700":"text-emerald-700"}`}>{stock===0?"Out of stock":stock<=5?`Only ${stock} left`:"In stock"}</p>
  </Link>;
}

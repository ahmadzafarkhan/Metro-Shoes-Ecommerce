import { cn } from "../../lib/utils";
const positions:Record<string,string>={heels:"0% 0%",tote:"50% 0%",scarf:"100% 0%",boots:"0% 100%",clutch:"50% 100%",sneakers:"100% 100%"};
export function ProductVisual({imageKey,className}:{imageKey:string;className?:string}){return <div aria-label="Product photograph" role="img" className={cn("bg-[#faf7f2] bg-[url('/images/catalogue-grid.png')] bg-[length:300%_200%] bg-no-repeat",className)} style={{backgroundPosition:positions[imageKey]||"0% 0%"}}/>}

"use client";
import {formatGhanaDate} from "@/lib/ghana-date";
import {useState} from "react";
import {api,ApiError} from "@/services/client";
import type {ExpiryCategory,VerifiedExpiryPage} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {CalendarClock} from "lucide-react";
const categories:{value:ExpiryCategory;label:string;description:string}[]=[
 {value:"soon",label:"Expiring in 7 days",description:"Eligible regular lots expiring after today and within seven calendar days."},
 {value:"expired",label:"Expired",description:"Positive physical lots with an expiry date today or earlier; already excluded from sale."},
 {value:"quarantined",label:"Quarantined",description:"Positive lots held from sale, including quarantined returns."},
 {value:"damaged",label:"Damaged",description:"Positive physical lots recorded as damaged."},
];
export function VerifiedExpiryRegister(){
 const [category,setCategory]=useState<ExpiryCategory>("soon"),[input,setInput]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const {data,loading,error,reload}=useApiData(async()=>{
   const value=await api<VerifiedExpiryPage>("admin.inventory.expiry.verified",{query:{category,page,q}});
   if(value.category!==category||value.page!==page||!value.asOfDate||!Array.isArray(value.rows))
     throw new ApiError("BAD_RESPONSE","The verified expiry register could not be established.");
   return value;
 },[category,page,q]);
 const description=categories.find(c=>c.value===category)?.description;
 return <section className="space-y-4">
 <header className="flex flex-wrap justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Expiry &amp; quarantine</h1><p className="text-sm text-muted-foreground">Production stock lot register · read-only physical inventory</p></div><Button variant="outline" onClick={reload} disabled={loading}>Refresh</Button></header>
 <p className="rounded-xl border bg-card p-3 text-sm">Quarantine, disposal and release require separately verified inspection and approval workflows. This register never changes stock or makes an unsafe lot sellable.</p>
 <div role="group" aria-label="Lot category" className="flex flex-wrap gap-2">{categories.map(c=><Button key={c.value} variant={category===c.value?"default":"outline"} aria-pressed={category===c.value} onClick={()=>{setCategory(c.value);setPage(1)}}>{c.label}</Button>)}</div>
 <p className="text-sm text-muted-foreground">{description} Categories can overlap.</p>
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(input.trim());setPage(1)}}><Input className="min-w-0 flex-1" type="search" aria-label="Search lots" placeholder="Product, SKU, variant or lot number" value={input} maxLength={100} onChange={e=>setInput(e.target.value)}/><Button type="submit">Search</Button><Button type="button" variant="outline" onClick={()=>{setInput("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={5} label="Loading production lot register"/>:error?<ErrorState message={error} onRetry={reload}/>:data?<><p className="text-sm font-medium">{data.locationName} · {data.asOfDate} UTC</p>{data.rows.length===0?<EmptyState icon={CalendarClock} title="No matching physical lots"/>:<div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="bg-muted/60"><tr><th className="p-3">Item</th><th className="p-3">Lot</th><th className="p-3">Physical quantity</th><th className="p-3">Expiry (UTC)</th><th className="p-3">Condition</th></tr></thead><tbody>{data.rows.map(l=><tr key={l.id} className="border-t"><td className="p-3">{l.productName}<p className="text-xs text-muted-foreground">{l.variantName}</p></td><td className="p-3 font-mono text-xs">{l.lotNumber}</td><td className="p-3 tabular-nums">{l.quantity} {l.unit}</td><td className="p-3 whitespace-nowrap">{l.expiryDate?formatGhanaDate(l.expiryDate):"Not recorded"}{l.daysLeft!==null&&<p className="text-xs text-muted-foreground">{l.daysLeft<=0?"Expired":l.daysLeft+" days left"}</p>}</td><td className="p-3">{l.kind.replaceAll("_"," ")}{l.isQuarantined&&" · quarantined"}</td></tr>)}</tbody></table></div>}{data.limitReached&&<p className="text-sm">Narrow the search to view further records.</p>}</>:null}
 <nav aria-label="Expiry register pages" className="flex flex-wrap justify-between items-center gap-2"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 </section>;
}

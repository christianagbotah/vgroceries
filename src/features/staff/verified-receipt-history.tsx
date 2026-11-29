"use client";
import {formatGhanaDate,formatGhanaDateTime} from "@/lib/ghana-date";
import {useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {SupplierReturnDialog} from "./supplier-return-dialog";
import type {MatchedReceiptHistoryRow,MatchedReceiptHistoryPage} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {formatMoney} from "@/lib/money";
import {ClipboardCheck,ChevronDown,PackagePlus} from "lucide-react";
export function VerifiedReceiptHistory(){
 const [returnLine,setReturnLine]=useState<MatchedReceiptHistoryRow["lines"][number]|null>(null);
 const [search,setSearch]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const {data,loading,error,reload}=useApiData(async()=>{
  const value=await api<MatchedReceiptHistoryPage>("admin.procurement.purchases.receipts",{query:{q,page}});
  if(value.page!==page||value.q!==q||value.orderId!==null||!Array.isArray(value.rows))throw new ApiError("BAD_RESPONSE","Receipt history could not be verified.");
  return value;
 },[q,page]);
 return <section className="space-y-4">
 <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Goods receiving</h1><p className="text-sm text-muted-foreground">Matched physical receipt history · {data?.locationName??"Configured stock branch"}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={loading} onClick={reload}>Refresh</Button><Button asChild variant="outline"><Link href="/admin/purchases/returns">Supplier returns</Link></Button><Button asChild><Link href="/admin/purchases"><PackagePlus className="size-4"/> Receive against purchase order</Link></Button></div></header>
 <p className="rounded-xl border bg-card p-3 text-sm">This register shows immutable supplier-linked receipts. Older or manual unlinked inventory receipts are not included. Original receipt quantities and inspection condition remain immutable. Current lot balances and live reservations are shown for supplier-return planning only; they are not an authorization to return, adjust stock, release quarantine or settle an invoice.</p>
 {data&&!loading&&!error&&<p className="text-xs text-muted-foreground">Current lot snapshot: {formatGhanaDateTime(data.observedAt,true)} · Refresh before reviewing a potential return.</p>}
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input type="search" className="min-w-0 flex-1" aria-label="Find receipt" maxLength={100} placeholder="Delivery reference, order, supplier or lot number" value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Search</Button><Button variant="outline" type="button" onClick={()=>{setSearch("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={5} label="Loading matched receipts"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="space-y-3">{data.rows.map(r=><details key={r.id} className="group rounded-xl border bg-card"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><h2 className="font-semibold break-words">{r.deliveryReference}</h2><p className="text-sm">{r.supplierCode} · {r.supplierName}</p><p className="text-xs text-muted-foreground break-all">{r.orderReference} · revision {r.orderVersion}</p><p className="text-xs text-muted-foreground">{formatGhanaDateTime(r.receivedAt,true)} · {r.lines.length} lot(s)</p></div><ChevronDown className="size-5 group-open:rotate-180"/></summary><div className="space-y-3 border-t p-4"><p className="text-xs break-all text-muted-foreground">Stock receipt: {r.stockReceiptId}</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/60"><tr><th className="p-2">Received item / lot</th><th className="p-2">Quantity at receipt</th><th className="p-2">Approved unit cost</th><th className="p-2">Expiry</th><th className="p-2">Condition at receipt</th><th className="p-2">Current lot balance</th><th className="p-2">Live reservations</th><th className="p-2">Current condition</th><th className="p-2">Return request</th></tr></thead><tbody>{r.lines.map(l=><tr key={l.id} className="border-t"><td className="p-2">{l.productName} · {l.variantName}<p className="text-xs text-muted-foreground">{l.sku} · {l.lotNumber}</p></td><td className="p-2 tabular-nums">{l.quantity} {l.unit}</td><td className="p-2 tabular-nums">{formatMoney(l.unitCostMinor)}</td><td className="p-2">{l.expiryDate?formatGhanaDate(l.expiryDate):"Not recorded"}</td><td className="p-2">{l.quarantinedAtReceipt?"Held in quarantine":"Not flagged at receipt"}</td><td className="p-2 tabular-nums">{l.currentLot.quantity} {l.unit}</td><td className="p-2 tabular-nums">{l.currentLot.activeReservedQuantity} {l.unit}</td><td className="p-2"><span className="capitalize">{l.currentLot.kind}</span>{l.currentLot.quarantined&&<p className="text-xs">Held in quarantine</p>}{l.currentLot.expiryDate&&<p className="text-xs">Expiry: {formatGhanaDate(l.currentLot.expiryDate)}</p>}</td><td className="p-2"><Button size="sm" variant="outline" disabled={Number(l.currentLot.quantity)<=Number(l.currentLot.activeReservedQuantity)||l.currentLot.kind!=="regular"} onClick={()=>setReturnLine(l)}>Request return</Button></td></tr>)}</tbody></table></div><p className="text-sm whitespace-pre-wrap break-words">Inspection: {r.note}</p></div></details>)}</div>:<EmptyState icon={ClipboardCheck} title="No matching supplier receipts"/>}
 {data?.limitReached&&<p className="text-sm">Narrow the search to view additional records.</p>}
 <nav className="flex items-center justify-between" aria-label="Receipt history pages"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 {returnLine&&<SupplierReturnDialog line={returnLine} onClose={()=>setReturnLine(null)} onSaved={()=>void reload()}/>}
 </section>;
}

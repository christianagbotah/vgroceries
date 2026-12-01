"use client";
import {CatalogueLaunchPanel} from "./catalogue-launch-panel";
import {useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import type {CatalogueIntegrityPage} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {ShieldCheck} from "lucide-react";
export default function CatalogueIntegrityPageView(){
 const [search,setSearch]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const {data,loading,error,reload}=useApiData(async()=>{
  const result=await api<CatalogueIntegrityPage>("admin.catalog.integrity",{query:{q,page}});
  if(result.q!==q||result.page!==page||!Array.isArray(result.rows))throw new ApiError("BAD_RESPONSE","Catalogue review could not be verified.");
  return result;
 },[q,page]);
 return <section className="space-y-4">
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Catalogue integrity</h1><p className="text-sm text-muted-foreground">Production SKU review · {data?.total??"—"} flagged variants</p></div><div className="flex gap-2"><Button asChild variant="outline"><Link href="/admin/products">Products</Link></Button><Button variant="outline" disabled={loading} onClick={reload}>Refresh</Button></div></header>
 <p className="rounded-xl border bg-card p-3 text-sm">UAT, DEMO and TEST SKU prefixes flag review candidates, not proof of disposable data. Confirm genuine catalogue information and reconcile physical stock, claims and history before retirement. No stock or publication state is changed here.</p>
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input className="flex-1 min-w-0" type="search" maxLength={100} aria-label="Search flagged variants" placeholder="SKU or product name" value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Search</Button><Button type="button" variant="outline" onClick={()=>{setSearch("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={5} label="Loading production catalogue review"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-sm text-left"><thead className="bg-muted/60"><tr><th className="p-3">Variant</th><th className="p-3">Publication</th><th className="p-3">Positive lots</th><th className="p-3">Active claims</th><th className="p-3">Transaction links</th><th className="p-3">Required review</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.variantId} className="border-t"><td className="p-3"><Link className="font-medium underline-offset-4 hover:underline" href={"/admin/products/"+encodeURIComponent(r.productId)}>{r.productName}</Link><p className="text-xs text-muted-foreground">{r.sku} · {r.variantName}</p></td><td className="p-3">{r.published?"Published":"Unpublished"}<p className="text-xs">{r.active?"Active":"Inactive"}</p></td><td className="p-3">{r.positiveLots}</td><td className="p-3">{r.activeClaims}<p className="text-xs">{r.unexpiredClaims} unexpired</p></td><td className="p-3 text-xs whitespace-nowrap">Orders: {r.orderLines}<br/>POS receipts: {r.posReceiptLines}<br/>Purchases: {r.purchaseLines}<br/>Transfers: {r.transferLines}<br/>POS holds: {r.posHoldLines}</td><td className="p-3 text-xs">{r.activeClaims?"Resolve claims before retirement":r.positiveLots?"Physical stock reconciliation required":r.orderLines||r.posReceiptLines||r.purchaseLines||r.transferLines||r.posHoldLines?"Preserve linked transaction history":"Verify source and disposition"}</td></tr>)}</tbody></table></div>:<EmptyState icon={ShieldCheck} title="No matching test-labelled variants"/>}
 {data?.limitReached&&<p className="text-sm">Narrow the search to view more results.</p>}
 <nav aria-label="Catalogue review pages" className="flex justify-between items-center"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 <CatalogueLaunchPanel/>
 </section>;
}

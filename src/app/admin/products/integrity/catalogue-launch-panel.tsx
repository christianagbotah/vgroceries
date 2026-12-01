"use client";
import {useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {catalogueLaunchReviewSchema} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {isDemoStaffSessionActive} from "@/features/staff/staff-demo-session";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {LoadingState,ErrorState} from "@/components/shared/states";
export function CatalogueLaunchPanel(){
 const [search,setSearch]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const {data,loading,error,reload}=useApiData(async()=>{
  if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real administrator session required.");
  const p=catalogueLaunchReviewSchema.safeParse(await api("admin.catalog.launch-review",{query:{q,page}}));
  if(!p.success||p.data.q!==q||p.data.page!==page||Object.values(p.data.summary).some(n=>n>p.data.total))throw new ApiError("BAD_RESPONSE","Launch review evidence could not be verified.");
  return p.data;
 },[q,page]);
 return <section className="space-y-3 rounded-xl border bg-card p-4">
  <header className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-serif text-xl font-bold">Commercial catalogue review</h2><p className="text-sm text-muted-foreground">Published products · metadata and linked operational evidence</p></div><Button variant="outline" disabled={loading} onClick={reload}>Refresh review</Button></header>
  <p className="text-sm">Read-only metadata review, not proof of product authenticity, physical inventory or permission to retire or publish. Verify actual pack sizes, prices, barcodes, image rights and stock before correcting any SKU.</p>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input className="min-w-0 flex-1" type="search" aria-label="Search published catalogue" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Review products</Button></form>
  {loading?<LoadingState rows={4} label="Loading published catalogue evidence"/>:error?<ErrorState message={error} onRetry={reload}/>:data&&<>
  <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">{[["Published",data.total],["Test-labelled",data.summary.withTestLabels],["No non-test active priced variant",data.summary.withoutNonTestPricedVariant],["No approved featured media",data.summary.withoutApprovedFeatured],["Missing approved media / alt text",data.summary.withoutAltText],["Inactive category",data.summary.inactiveCategory]].map(([label,n])=><div className="rounded-lg border p-3" key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="text-xl font-semibold">{n}</p></div>)}</div>
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Product</th><th className="p-2">Review gaps</th><th className="p-2">Physical / claim evidence</th><th className="p-2">Linked history</th></tr></thead><tbody>{data.rows.map(r=>{
   const flags=[r.testLabelled?"Test-labelled variants":null,!r.nonTestActivePriced?"No non-test active priced variant":null,!r.approvedFeatured?"Featured approval missing":!r.featuredAltText?"Alt text missing":null,!r.categoryActive?"Inactive category":null].filter(Boolean);
   return <tr className="border-t align-top" key={r.productId}><td className="p-2"><Link className="font-medium underline" href={"/admin/products/"+encodeURIComponent(r.productId)}>{r.name}</Link><p>{r.categoryName} · {r.variantCount} variants</p></td><td className="p-2">{flags.length?flags.join("; "):"No listed metadata gaps; verify real goods"}</td><td className="p-2 whitespace-nowrap">{r.positiveLots} positive lots · {r.activeClaims} active claims</td><td className="p-2 text-xs">Orders {r.orderLines} · POS {r.posReceiptLines} · Purchases {r.purchaseLines} · Transfers {r.transferLines} · Holds {r.posHoldLines}</td></tr>})}</tbody></table>{!data.rows.length&&<p className="p-3">No matching published products.</p>}</div>
  <nav aria-label="Commercial review pages" className="flex items-center justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!data.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>{data.limitReached&&<p>Narrow the search for more rows.</p>}
  </>}
 </section>;
}

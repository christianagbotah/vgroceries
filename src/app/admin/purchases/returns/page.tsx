"use client";
import {useRef,useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {supplierReturnActionSchema,type SupplierReturnPage,type SupplierReturnRow,type ProcurementPoOutcome} from "@/services/contracts";
import {formatGhanaDateTime} from "@/lib/ghana-date";
import {formatMoney} from "@/lib/money";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Label} from "@/components/ui/label";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {ClipboardList} from "lucide-react";
export default function SupplierReturnsPage(){
 const [q,setQ]=useState(""),[search,setSearch]=useState(""),[page,setPage]=useState(1),[decision,setDecision]=useState<{row:SupplierReturnRow;action:"approve"|"reject"|"cancel"}|null>(null),[note,setNote]=useState(""),[failure,setFailure]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false),retry=useRef<{hash:string;key:string}|null>(null);
 const {data,loading,error,reload}=useApiData(async()=>{const r=await api<SupplierReturnPage>("admin.procurement.returns.list",{query:{q,page}});if(r.q!==q||r.page!==page||!Array.isArray(r.rows))throw new ApiError("BAD_RESPONSE","Supplier return history could not be verified.");return r;},[q,page]);
 function begin(row:SupplierReturnRow,action:"approve"|"reject"|"cancel"){setNote("");setFailure("");retry.current=null;setDecision({row,action});}
 async function save(){
  if(!decision||lock.current)return;
  const parsed=supplierReturnActionSchema.safeParse({version:decision.row.version,action:decision.action,note});
  if(!parsed.success){setFailure("Enter a decision note.");return;}
  const hash=JSON.stringify({id:decision.row.id,...parsed.data});if(retry.current?.hash!==hash)retry.current={hash,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setFailure("");
  try{const r=await api<ProcurementPoOutcome>("admin.procurement.returns.action",{query:{id:decision.row.id},body:parsed.data,idempotencyKey:retry.current.key});if(r.id!==decision.row.id||r.version!==decision.row.version+1||r.status!==({approve:"approved",reject:"rejected",cancel:"cancelled"} as const)[decision.action])throw new ApiError("BAD_RESPONSE","Return decision could not be verified.");setDecision(null);await reload();}
  catch(e){setFailure(e instanceof ApiError?e.message:"Could not verify decision. Retry the same details.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="space-y-4"><header className="flex flex-wrap justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Supplier returns</h1><p className="text-sm text-muted-foreground">{data?.locationName??"Configured stock branch"}</p></div><div className="flex gap-2"><Button asChild><Link href="/admin/inventory/receiving">Request from received lot</Link></Button><Button variant="outline" disabled={loading} onClick={reload}>Refresh</Button></div></header><p className="rounded-xl border bg-card p-3 text-sm">Approval records authorization only. Stock is not held or deducted, goods have not been dispatched, and no supplier credit or payable has been created. Physical handover requires a separate verified workflow.</p><form className="flex gap-2" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input type="search" aria-label="Search returns" placeholder="Supplier, SKU, lot or reference" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Search</Button></form>
 {loading?<LoadingState rows={5} label="Loading supplier returns"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="space-y-3">{data.rows.map(r=><article key={r.id} className="rounded-xl border bg-card p-4 space-y-2"><h2 className="font-semibold break-all">{r.reference}</h2><p className="text-sm">{r.supplierName} · {r.productName} · {r.variantName}</p><p className="text-xs text-muted-foreground">{r.sku} · {r.lotNumber} · {r.deliveryReference} · {formatGhanaDateTime(r.createdAt)}</p><p className="text-sm capitalize">{r.status} · {r.quantity} {r.unit} · Estimated value {formatMoney(r.estimatedMinor)}</p><p className="text-sm break-words">{r.reason.replaceAll("_"," ")}: {r.note}</p>{r.decisionNote&&<p className="text-sm">Decision: {r.decisionNote}</p>}<div className="flex gap-2 flex-wrap">{r.canDecide&&<><Button size="sm" onClick={()=>begin(r,"approve")}>Approve request</Button><Button size="sm" variant="outline" onClick={()=>begin(r,"reject")}>Reject</Button></>}{r.canCancel&&<Button size="sm" variant="outline" onClick={()=>begin(r,"cancel")}>Cancel request</Button>}</div></article>)}</div>:<EmptyState icon={ClipboardList} title="No matching supplier returns"/>}
 {data?.limitReached&&<p className="text-sm">Narrow the search for additional records.</p>}<nav className="flex justify-between items-center"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav><Dialog open={!!decision} onOpenChange={v=>{if(!v&&!lock.current)setDecision(null)}}><DialogContent><DialogHeader><DialogTitle className="capitalize">{decision?.action} supplier return</DialogTitle><DialogDescription>No physical stock or supplier balance is changed.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><Label htmlFor="return-decision-note">Decision note</Label><Textarea id="return-decision-note" required maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/>{failure&&<p role="alert" className="text-sm text-destructive">{failure}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setDecision(null)}>Close</Button><Button type="submit" disabled={busy||note.trim().length<3} className="capitalize">{busy?"Saving…":decision?.action}</Button></DialogFooter></form></DialogContent></Dialog></section>;
}

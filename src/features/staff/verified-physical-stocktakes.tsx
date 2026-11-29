"use client";
import {formatGhanaDateTime} from "@/lib/ghana-date";
import {useRef,useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {physicalStocktakeOpenSchema,physicalStocktakeActionSchema,physicalStocktakeCorrectionSchema,physicalStocktakeStatuses,type PhysicalStocktakeStatus,type PhysicalStocktakeRow,type PhysicalStocktakePage,type PhysicalStocktakeOutcome,type PhysicalStocktakeCorrectionOutcome,type PhysicalCountOptions,type PhysicalCountLot} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {useToast} from "@/hooks/use-toast";
import {ClipboardList,Plus} from "lucide-react";
type Status="all"|PhysicalStocktakeStatus;
type Action="submit"|"review"|"reject"|"cancel"|"correction";
const correctionUiEnabled=process.env.NEXT_PUBLIC_STOCK_ADJUSTMENTS_UAT==="1";
export function VerifiedPhysicalStocktakes(){
 const {toast}=useToast(),[status,setStatus]=useState<Status>("all"),[q,setQ]=useState(""),[search,setSearch]=useState(""),[page,setPage]=useState(1);
 const [opening,setOpening]=useState(false),[lotSearch,setLotSearch]=useState(""),[selected,setSelected]=useState<PhysicalCountLot[]>([]);
 const [action,setAction]=useState<{row:PhysicalStocktakeRow;kind:Action;lotId?:string}|null>(null),[counts,setCounts]=useState<Record<string,string>>({}),[confirmed,setConfirmed]=useState(false);
 const [note,setNote]=useState(""),[busy,setBusy]=useState(false),[failure,setFailure]=useState("");
 const lock=useRef(false),retry=useRef<{fingerprint:string;key:string}|null>(null);
 const {data,loading,error,reload}=useApiData(async()=>{
  const r=await api<PhysicalStocktakePage>("admin.inventory.physicalCounts.list",{query:{status,q,page}});
  if(r.page!==page||r.q!==q||r.status!==status||!Array.isArray(r.rows))throw new ApiError("BAD_RESPONSE","Physical count history could not be verified.");
  return r;
 },[status,q,page]);
 const options=useApiData(async()=>{
  if(!opening)return null;
  const r=await api<PhysicalCountOptions>("admin.inventory.physicalCounts.lots",{query:{q:lotSearch.trim()}});
  if(r.q!==lotSearch.trim()||!Array.isArray(r.rows))throw new ApiError("BAD_RESPONSE","Physical lot options could not be verified.");
  return r;
 },[opening,lotSearch]);
 function reset(){setNote("");setFailure("");retry.current=null;}
 function begin(){reset();setSelected([]);setLotSearch("");setOpening(true);}
 function beginAction(row:PhysicalStocktakeRow,kind:Action,lotId?:string){reset();setCounts(Object.fromEntries(row.lines.map(l=>[l.lotId,""])));setConfirmed(false);setAction({row,kind,lotId});}
 async function send(op:string,body:Record<string,unknown>,id:string|undefined,expectedVersion:number,expectedStatus:PhysicalStocktakeStatus){
  if(lock.current)return;
  const fingerprint=JSON.stringify({op,id,body});
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setFailure("");
  try{
   const result=await api<PhysicalStocktakeOutcome|PhysicalStocktakeCorrectionOutcome>(op,{query:id?{id}:undefined,body,idempotencyKey:retry.current.key});
   if(!result.id||!result.reference||result.version!==expectedVersion||result.status!==expectedStatus||(id&&id!==result.id)||(op==="admin.inventory.physicalCounts.correction"&&!("adjustmentId" in result&&result.adjustmentId)))throw new ApiError("BAD_RESPONSE","Count outcome could not be verified. Retry the same data.");
   setOpening(false);setAction(null);retry.current=null;toast({title:op==="admin.inventory.physicalCounts.correction"?"Correction requested for independent approval":"Physical count "+result.status,description:"No inventory balances were changed."});await reload();
  }catch(e){setFailure(e instanceof ApiError?e.message:"Count outcome could not be verified. Retry the same information or refresh.");}
  finally{lock.current=false;setBusy(false);}
 }
 function saveOpen(){
  const parsed=physicalStocktakeOpenSchema.safeParse({lotIds:selected.map(l=>l.lotId),note});
  if(!parsed.success){setFailure("Choose 1–50 distinct lots and enter a count reason.");return;}
  void send("admin.inventory.physicalCounts.open",parsed.data,undefined,1,"open");
 }
 function saveAction(){
  if(!action)return;
  if(action.kind==="correction"){
   const parsed=physicalStocktakeCorrectionSchema.safeParse({version:action.row.version,lotId:action.lotId,note});
   if(!parsed.success){setFailure("Enter a correction justification of at least 8 characters.");return;}
   void send("admin.inventory.physicalCounts.correction",parsed.data,action.row.id,action.row.version+1,"reviewed");return;
  }
  const parsed=physicalStocktakeActionSchema.safeParse({version:action.row.version,action:action.kind,note,...(action.kind==="submit"?{confirmedCount:confirmed,counts:action.row.lines.map(l=>({lotId:l.lotId,quantity:counts[l.lotId]??""}))}:{})});
  if(!parsed.success){setFailure("Enter a reason and, when submitting, valid nonnegative quantities for every selected lot and physical count confirmation.");return;}
  const next:Record<Exclude<Action,"correction">,PhysicalStocktakeStatus>={submit:"submitted",review:"reviewed",reject:"rejected",cancel:"cancelled"};
  void send("admin.inventory.physicalCounts.action",parsed.data,action.row.id,action.row.version+1,next[action.kind]);
 }
 return <section className="space-y-4">
 <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Physical stocktakes</h1><p className="text-sm text-muted-foreground">Lot-level physical count evidence · {data?.locationName??"Configured stock branch"}</p></div><div className="flex gap-2"><Button variant="outline" disabled={loading} onClick={reload}>Refresh</Button><Button disabled={loading||!!error||!data} onClick={begin}><Plus className="size-4"/> Open count</Button></div></header>
 <p className="rounded-xl border bg-card p-3 text-sm">Select the specific physical lots to count. These are not whole-branch counts. The baseline is captured when the record opens; changed lot quantities, state or movement history require a fresh count. Independent review records evidence only and does not adjust stock, release quarantine or reconcile accounting. Corrections remain a separate approval workflow.</p>
 {data?.rows.some(r=>r.correctionsEnabled)&&correctionUiEnabled?<Button asChild variant="outline"><Link href="/admin/inventory/adjustments">Review pending stock corrections</Link></Button>:<p className="text-sm text-muted-foreground">Stock correction commands are disabled for this environment. Reviewed variances are retained as evidence.</p>}
 <div role="group" aria-label="Stocktake status" className="flex flex-wrap gap-2">{(["all",...physicalStocktakeStatuses] as const).map(s=><Button key={s} variant={status===s?"default":"outline"} aria-pressed={status===s} className="capitalize" onClick={()=>{setStatus(s);setPage(1)}}>{s}</Button>)}</div>
 <form className="flex gap-2 flex-wrap" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input type="search" aria-label="Search stocktakes" className="min-w-0 flex-1" placeholder="Reference, SKU, product or lot" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Search</Button><Button type="button" variant="outline" onClick={()=>{setSearch("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={4} label="Loading physical counts"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="space-y-3">{data.rows.map(r=><article key={r.id} className="rounded-xl border bg-card p-4 space-y-3"><div><h2 className="font-semibold break-all">{r.reference}</h2><p className="text-xs text-muted-foreground capitalize">{r.status} · revision {r.version} · {formatGhanaDateTime(r.createdAt,true)}</p></div><p className="text-sm break-words">{r.note}</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/60"><tr><th className="p-2">Physical lot</th><th className="p-2">Baseline</th><th className="p-2">Counted</th><th className="p-2">Variance</th><th className="p-2">Correction</th></tr></thead><tbody>{r.lines.map(l=><tr key={l.lotId} className="border-t"><td className="p-2">{l.productName} · {l.variantName}<p className="text-xs text-muted-foreground">{l.sku} · {l.lotNumber} · {l.kind}{l.quarantined?" · quarantine":""}</p></td><td className="p-2">{l.expectedQty} {l.unit}</td><td className="p-2">{l.countedQty??"Not counted"}</td><td className="p-2">{l.variance??"—"}</td><td className="p-2">{l.correction?<span className="capitalize">{l.correction.status.replaceAll("_"," ")}</span>:l.canRequestCorrection&&correctionUiEnabled?<Button size="sm" variant="outline" onClick={()=>beginAction(r,"correction",l.lotId)}>Request correction</Button>:<span className="text-muted-foreground">Not requested</span>}</td></tr>)}</tbody></table></div>{r.submissionNote&&<p className="text-sm break-words">Count note: {r.submissionNote}</p>}{r.reviewNote&&<p className="text-sm break-words">Review note: {r.reviewNote}</p>}<div className="flex flex-wrap gap-2">{r.canSubmit&&<Button size="sm" onClick={()=>beginAction(r,"submit")}>Enter and submit counts</Button>}{r.canReview&&<><Button size="sm" onClick={()=>beginAction(r,"review")}>Review evidence</Button><Button size="sm" variant="outline" onClick={()=>beginAction(r,"reject")}>Reject / recount</Button></>}{r.canCancel&&<Button size="sm" variant="outline" onClick={()=>beginAction(r,"cancel")}>Cancel count</Button>}</div></article>)}</div>:<EmptyState icon={ClipboardList} title="No matching physical stocktakes"/>}
 {data?.limitReached&&<p className="text-sm">Narrow your search to view further records.</p>}
 <nav className="flex justify-between items-center" aria-label="Stocktake pages"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 <Dialog open={opening} onOpenChange={v=>{if(!lock.current)setOpening(v)}}><DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Open physical lot count</DialogTitle><DialogDescription>Search physical lots and select up to 50. The server captures their current baseline, not the quantity shown in this selection screen.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();saveOpen()}}><Label htmlFor="count-lot-search">Find lot by SKU, product or lot number</Label><Input id="count-lot-search" value={lotSearch} maxLength={100} disabled={busy} onChange={e=>setLotSearch(e.target.value)}/><p className="text-sm">{selected.length} selected</p>{selected.length>0&&<div className="flex flex-wrap gap-2">{selected.map(l=><Button key={l.lotId} type="button" variant="outline" size="sm" disabled={busy} onClick={()=>setSelected(xs=>xs.filter(x=>x.lotId!==l.lotId))}>{l.sku} · {l.lotNumber} ×</Button>)}</div>}
 {options.loading?<LoadingState rows={3} label="Loading lots"/>:options.error?<ErrorState message={options.error} onRetry={options.reload}/>:<div className="max-h-60 overflow-y-auto space-y-1">{options.data?.rows.map(l=>{const checked=selected.some(s=>s.lotId===l.lotId);return <label key={l.lotId} className="flex items-start gap-2 rounded-md border p-2 text-sm"><input type="checkbox" checked={checked} disabled={busy||(!checked&&selected.length>=50)} onChange={e=>setSelected(xs=>e.target.checked?[...xs,l]:xs.filter(x=>x.lotId!==l.lotId))}/><span>{l.productName} · {l.variantName}<span className="block text-xs text-muted-foreground">{l.sku} · {l.lotNumber} · {l.unit} · {l.kind}{l.quarantined?" · quarantine":""}</span></span></label>})}</div>}
 {options.data?.capped&&<p className="text-xs">Search to narrow available lots.</p>}<Label htmlFor="count-open-note">Reason for count</Label><Textarea id="count-open-note" required maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/>{failure&&<p role="alert" className="text-sm text-destructive">{failure}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setOpening(false)}>Cancel</Button><Button type="submit" disabled={busy||!selected.length||options.loading||!!options.error}>{busy?"Opening…":"Open count"}</Button></DialogFooter></form></DialogContent></Dialog>
 <Dialog open={!!action} onOpenChange={v=>{if(!v&&!lock.current)setAction(null)}}><DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle className="capitalize">{action?.kind==="correction"?"Request count-linked correction":action?.kind+" physical count"}</DialogTitle><DialogDescription>{action?.row.reference} · {action?.kind==="correction"?"The recorded variance will become a pending adjustment requiring independent approval.":"Evidence only. No stock balances are changed."}</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();saveAction()}}>{action?.kind==="submit"&&<><div className="space-y-2">{action.row.lines.map(l=><div key={l.lotId} className="rounded-md border p-3"><Label htmlFor={"count-"+l.lotId}>{l.productName} · {l.variantName} · {l.lotNumber} ({l.unit})</Label><Input id={"count-"+l.lotId} required inputMode="decimal" maxLength={16} value={counts[l.lotId]??""} disabled={busy} onChange={e=>setCounts(xs=>({...xs,[l.lotId]:e.target.value}))}/></div>)}</div><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I physically counted every selected lot and verified these quantities.</label></>}<Label htmlFor="count-action-note">Reason / evidence note</Label><Textarea id="count-action-note" required maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/>{failure&&<p role="alert" className="text-sm text-destructive">{failure}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setAction(null)}>Close</Button><Button type="submit" disabled={busy||note.trim().length<(action?.kind==="correction"?8:3)||(action?.kind==="submit"&&!confirmed)} className="capitalize">{busy?"Saving…":action?.kind}</Button></DialogFooter></form></DialogContent></Dialog>
 </section>;
}

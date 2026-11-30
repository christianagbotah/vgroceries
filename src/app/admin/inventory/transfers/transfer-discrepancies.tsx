"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatDateTime} from "@/lib/format";
import {formatTransferMoney,transferDiscrepancyCommandSchema,type TransferDiscrepancyRegister,type InternalTransferRow,type TransferOptions} from "../../../../../packages/contracts/src/internal-transfers";
export function TransferDiscrepancyPanel({row,options,onReload}:{row:InternalTransferRow;options:TransferOptions;onReload:()=>void|Promise<unknown>}){
 const [data,setData]=useState<TransferDiscrepancyRegister|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [action,setAction]=useState<"observe"|"resolve_missing">("observe"),[lot,setLot]=useState(""),[kind,setKind]=useState("missing"),[quantity,setQuantity]=useState(""),[discrepancy,setDiscrepancy]=useState("");
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[uncertain,setUncertain]=useState(false);
 const lock=useRef(false),retry=useRef<{key:string;body:unknown}|null>(null);
 const atDestination=options.role==="admin"||options.locations.some(l=>l.id===row.destinationId);
 async function refresh(){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferDiscrepancies(row.id));}catch(e){setError(e instanceof Error?e.message:"Unable to verify discrepancies.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&!data?.commandsEnabled))return;
  if(!retry.current){
   const parsed=transferDiscrepancyCommandSchema.safeParse(action==="observe"?{action,dispatchLotId:lot,kind,quantity,reference,note,confirmed}:{action,discrepancyId:discrepancy,reference,note,confirmed});
   if(!parsed.success){setError("Complete the quantity, reference and confirmed evidence.");return;}
   retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferDiscrepancyCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setReference("");setNote("");setConfirmed(false);setQuantity("");await onReload();}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Review the register or retry the unchanged request.");}
  finally{lock.current=false;setBusy(false);}
 }
 const missing=data?.items.filter(o=>!o.resolution&&o.kind==="missing")??[];
 const disabled=busy||uncertain;
 return <section className="space-y-3 rounded-lg border p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Transfer discrepancy register</h2><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void refresh()}>{data?"Refresh evidence":"Load discrepancy evidence"}</Button></div>
  <p className="text-xs text-muted-foreground">Unresolved observations block closure. Damaged, expired and mismatched lots cannot enter saleable stock through an ordinary receipt. No financial write-off or stock movement is created here.</p>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {data&&<><p>{data.items.filter(o=>!o.resolution).length} unresolved observations</p>
   {data.items.length?<div className="space-y-2">{data.items.map(o=><div key={o.id} className="rounded-md border p-2 break-words"><p className="font-medium">{o.kind.replaceAll("_"," ")} · {o.quantity} · {formatTransferMoney(o.observedValueMinor)} · {o.resolution?"Resolved":"Unresolved"}</p><p>Batch {row.dispatch?.lots.find(l=>l.id===o.dispatchLotId)?.lotNumber??o.dispatchLotId} · {o.reference} · {formatDateTime(o.observedAt)}</p><p>{o.note}</p>{o.resolution&&<p>Independent review: {o.resolution.reference} · {formatDateTime(o.resolution.resolvedAt)} · {o.resolution.note}</p>}</div>)}</div>:<p className="text-muted-foreground">No recorded discrepancies.</p>}
   {((data.commandsEnabled&&atDestination)||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
    <label className="block">Action<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={action} disabled={disabled} onChange={e=>setAction(e.target.value as typeof action)}><option value="observe">Record observed discrepancy</option>{options.role==="admin"&&<option value="resolve_missing">Independently reconcile located missing goods</option>}</select></label>
    {action==="observe"?<><label className="block">Dispatch batch<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={lot} disabled={disabled} onChange={e=>setLot(e.target.value)}><option value="">Select outstanding batch</option>{row.receiptProgress?.lots.filter(l=>l.remainingQuantity!=="0"&&!data.items.some(o=>o.dispatchLotId===l.dispatchLotId&&!o.resolution)).map(l=><option key={l.dispatchLotId} value={l.dispatchLotId}>{row.dispatch?.lots.find(d=>d.id===l.dispatchLotId)?.lotNumber} · outstanding {l.remainingQuantity}</option>)}</select></label><label className="block">Condition<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={kind} disabled={disabled} onChange={e=>setKind(e.target.value)}><option value="missing">Missing</option><option value="damaged">Damaged</option><option value="expired">Expired</option><option value="quantity_mismatch">Quantity mismatch</option></select></label><label className="block">Observed quantity<Input inputMode="decimal" required maxLength={16} disabled={disabled} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label></>:<label className="block">Missing-stock observation<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={discrepancy} disabled={disabled} onChange={e=>setDiscrepancy(e.target.value)}><option value="">Select observation</option>{missing.map(o=><option key={o.id} value={o.id}>{o.reference} · {o.quantity}</option>)}</select><span className="text-xs text-muted-foreground">Later verified receipts must cover the missing quantity. Reviewer must be independent of observer, dispatcher and later receiver.</span></label>}
    <label className="block">Evidence reference<Input required maxLength={128} disabled={disabled} value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <label className="block">Evidence and review notes<Textarea required minLength={8} maxLength={500} disabled={disabled} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the actual evidence; this is not a stock adjustment or payment.</label>
    <Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry same evidence":"Save evidence"}</Button>
   </form>}
  </>}
 </section>;
}

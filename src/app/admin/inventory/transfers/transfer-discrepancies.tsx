"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatDateTime} from "@/lib/format";
import {formatTransferMoney,transferDiscrepancyCommandSchema,type TransferDiscrepancyRegister,type InternalTransferRow,type TransferOptions} from "../../../../../packages/contracts/src/internal-transfers";
type Action="observe"|"resolve_missing"|"request_disposition"|"decide_disposition";
export function TransferDiscrepancyPanel({row,options,onReload}:{row:InternalTransferRow;options:TransferOptions;onReload:()=>void|Promise<unknown>}){
 const [data,setData]=useState<TransferDiscrepancyRegister|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [action,setAction]=useState<Action>("observe"),[lot,setLot]=useState(""),[kind,setKind]=useState("missing"),[quantity,setQuantity]=useState(""),[discrepancy,setDiscrepancy]=useState(""),[requestId,setRequestId]=useState(""),[outcome,setOutcome]=useState("approved");
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[uncertain,setUncertain]=useState(false);
 const lock=useRef(false),retry=useRef<{key:string;body:unknown}|null>(null);
 const atDestination=options.role==="admin"||options.locations.some(l=>l.id===row.destinationId);
 const unresolved=data?.items.filter(o=>!o.resolution&&!o.dispositionRequests?.some(p=>p.decision?.outcome==="approved"))??[];
 const available=unresolved.filter(o=>!o.dispositionRequests?.some(p=>!p.decision));
 const missing=available.filter(o=>o.kind==="missing");
 const pending=unresolved.flatMap(o=>(o.dispositionRequests??[]).filter(p=>!p.decision).map(p=>({...p,observationReference:o.reference})));
 const selected=available.find(o=>o.id===discrepancy);
 async function refresh(){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferDiscrepancies(row.id));}catch(e){setError(e instanceof Error?e.message:"Unable to verify discrepancies.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&(!data?.commandsEnabled||((action==="request_disposition"||action==="decide_disposition")&&!data.dispositionCommandsEnabled))))return;
  if(!retry.current){
   const details=action==="observe"?{dispatchLotId:lot,kind,quantity}:action==="resolve_missing"?{discrepancyId:discrepancy}:action==="request_disposition"?{discrepancyId:discrepancy,kind:selected?.kind==="missing"?"loss":"quarantine"}:{requestId,outcome};
   const parsed=transferDiscrepancyCommandSchema.safeParse({action,...details,reference,note,confirmed});
   if(!parsed.success){setError("Complete the selection, reference and confirmed evidence.");return;}
   retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferDiscrepancyCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setReference("");setNote("");setConfirmed(false);setQuantity("");await onReload();}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Review the register or retry the unchanged request.");}
  finally{lock.current=false;setBusy(false);}
 }
 const disabled=busy||uncertain;
 return <section className="space-y-3 rounded-lg border p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Transfer discrepancy register</h2><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void refresh()}>{data?"Refresh evidence":"Load discrepancy evidence"}</Button></div>
  <p className="text-xs text-muted-foreground">Unresolved observations block closure. Independently approved quarantine records physical held goods, not saleable stock. Missing-stock loss does not admit physical stock. No financial journal is created.</p>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {data&&<><p>{unresolved.length} unresolved observations · {pending.length} disposition requests awaiting review</p>
   {data.items.length?<div className="space-y-2">{data.items.map(o=><div key={o.id} className="rounded-md border p-2 break-words"><p className="font-medium">{o.kind.replaceAll("_"," ")} · {o.quantity} · {formatTransferMoney(o.observedValueMinor)} · {o.resolution||o.dispositionRequests?.some(p=>p.decision?.outcome==="approved")?"Reconciled":"Unresolved"}</p><p>Batch {row.dispatch?.lots.find(l=>l.id===o.dispatchLotId)?.lotNumber??o.dispatchLotId} · {o.reference} · {formatDateTime(o.observedAt)}</p><p>{o.note}</p>{o.resolution&&<p>Independent review: {o.resolution.reference} · {formatDateTime(o.resolution.resolvedAt)} · {o.resolution.note}</p>}{o.dispositionRequests?.map(p=><div key={p.id} className="mt-2 rounded border p-2 text-sm"><p className="font-medium">{p.kind==="quarantine"?"Quarantine custody":"Missing-stock loss"} · {p.quantity} · {formatTransferMoney(p.valueMinor)} · {p.decision?.outcome??"Awaiting independent review"}</p><p>{p.reference} · {p.note}</p>{p.decision&&<p>{p.decision.reference} · {p.decision.note}{p.decision.quarantineLotId?" · Held lot "+p.decision.quarantineLotId:""}</p>}</div>)}</div>)}</div>:<p className="text-muted-foreground">No recorded discrepancies.</p>}
   {((data.commandsEnabled&&atDestination)||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
    <label className="block">Action<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={action} disabled={disabled} onChange={e=>{setAction(e.target.value as Action);setDiscrepancy("");setRequestId("");setConfirmed(false)}}><option value="observe">Record observed discrepancy</option>{options.role==="admin"&&<option value="resolve_missing">Reconcile located missing goods</option>}{data.dispositionCommandsEnabled&&<option value="request_disposition">Request quarantine or missing-stock loss</option>}{data.dispositionCommandsEnabled&&options.role==="admin"&&<option value="decide_disposition">Independently review disposition request</option>}</select></label>
    {action==="observe"?<><label className="block">Dispatch batch<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={lot} disabled={disabled} onChange={e=>setLot(e.target.value)}><option value="">Select outstanding batch</option>{row.receiptProgress?.lots.filter(l=>l.remainingQuantity!=="0"&&!unresolved.some(o=>o.dispatchLotId===l.dispatchLotId)).map(l=><option key={l.dispatchLotId} value={l.dispatchLotId}>{row.dispatch?.lots.find(d=>d.id===l.dispatchLotId)?.lotNumber} · outstanding {l.remainingQuantity}</option>)}</select></label><label className="block">Condition<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={kind} disabled={disabled} onChange={e=>setKind(e.target.value)}><option value="missing">Missing</option><option value="damaged">Damaged</option><option value="expired">Expired</option><option value="quantity_mismatch">Quantity mismatch</option></select></label><label className="block">Observed quantity<Input inputMode="decimal" required maxLength={16} disabled={disabled} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label></>:action==="decide_disposition"?<><label className="block">Pending request<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={requestId} disabled={disabled} onChange={e=>setRequestId(e.target.value)}><option value="">Select pending request</option>{pending.map(p=><option key={p.id} value={p.id}>{p.observationReference} · {p.kind} · {p.quantity} · {formatTransferMoney(p.valueMinor)}</option>)}</select></label><label className="block">Decision<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={outcome} disabled={disabled} onChange={e=>setOutcome(e.target.value)}><option value="approved">Approve verified disposition</option><option value="rejected">Reject and return for evidence</option></select></label></>:<label className="block">Observation<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={discrepancy} disabled={disabled} onChange={e=>setDiscrepancy(e.target.value)}><option value="">Select observation</option>{(action==="resolve_missing"?missing:available).map(o=><option key={o.id} value={o.id}>{o.reference} · {o.kind} · {o.quantity}</option>)}</select><span className="text-xs text-muted-foreground">{action==="resolve_missing"?"Later physical receipts must cover the missing quantity; independent reviewer required.":selected?.kind==="missing"?"Document actual irrecoverable missing stock after verified search. No inventory admission.":"Confirm original batch identity and physical custody at the destination. Unaffected quantities must be reconciled first."}</span></label>}
    <label className="block">Evidence reference<Input required maxLength={128} disabled={disabled} value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <label className="block">Evidence and review notes<Textarea required minLength={8} maxLength={500} disabled={disabled} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the actual evidence and, for approval, independently verified the stated physical custody or missing-stock loss.</label>
    <Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry same evidence":"Save evidence"}</Button>
   </form>}
  </>}
 </section>;
}

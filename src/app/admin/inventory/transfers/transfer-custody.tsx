"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatTransferMoney,type InternalTransferRow} from "../../../../../packages/contracts/src/internal-transfers";
import {transferCustodyCommandSchema,type TransferCustodyWorkspace} from "../../../../../packages/contracts/src/transfer-custody";
export function TransferCustodyPanel({row,role}:{row:InternalTransferRow;role:string}){
 const [data,setData]=useState<TransferCustodyWorkspace|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false);
 const [action,setAction]=useState("request"),[dispositionId,setDisposition]=useState(""),[requestId,setRequest]=useState(""),[resolution,setResolution]=useState("dispose"),[outcome,setOutcome]=useState("approved"),[reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false);
 const lock=useRef(false),retry=useRef<{body:unknown;key:string}|null>(null);
 const available=data?.items.filter(x=>x.heldQuantity!=="0"&&!x.requests.some(q=>!q.decision||q.decision.outcome==="approved"))??[];
 const pending=data?.items.flatMap(x=>x.requests.filter(q=>!q.decision&&q.requestedBy!==data.actorId).map(q=>({...q,lotNumber:x.lotNumber})))??[];
 const selected=available.find(x=>x.dispositionId===dispositionId);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferCustody(row.id));}catch(e){setError(e instanceof Error?e.message:"Custody evidence unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&!data?.commandsEnabled))return;
  if(!retry.current){const parsed=transferCustodyCommandSchema.safeParse({action,...(action==="request"?{dispositionId,resolution}:{requestId,outcome}),reference,note,confirmed});
   if(!parsed.success){setError("Complete selections and confirmed physical evidence.");return;}retry.current={body:parsed.data,key:crypto.randomUUID()};}
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferCustodyCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setReference("");setNote("");setConfirmed(false);}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Retry unchanged request to reconcile outcome.");}
  finally{lock.current=false;setBusy(false);}
 }
 const disabled=busy||uncertain;
 return <section className="space-y-3 rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Quarantine custody resolution</h2><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void load()}>{data?"Refresh custody":"Load held stock evidence"}</Button></div>
 <p className="text-xs text-muted-foreground">Whole-lot disposition only. Release is limited to a verified quantity mismatch with a known future expiry and independently confirmed safe product identity. Damaged or expired goods cannot be released. The original held lot remains quarantined; release creates a linked new saleable lot. Disposal records actual witnessed removal. No financial journal is created by this action.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {data&&<>{!data.commandsEnabled&&<p>Custody actions are disabled; evidence is read-only.</p>}
 {data.items.length?data.items.map(x=><div key={x.dispositionId} className="space-y-1 rounded border p-2"><p className="font-medium">{x.lotNumber} · {x.kind.replaceAll("_"," ")} · held {x.heldQuantity} of {x.quantity}</p><p>Expiry {x.expiryDate??"Unknown"} · original {formatTransferMoney(x.originalValueMinor)} · nominal {formatTransferMoney(x.nominalValueMinor)}</p>{x.requests.map(q=><div key={q.id} className="rounded border p-2"><p>{q.action} · {q.decision?.outcome??"Awaiting independent review"} · {q.reference}</p><p className="break-words">{q.note}</p>{q.decision&&<p>Review: {q.decision.reference} · {q.decision.note}{q.decision.releaseLotId?" · linked lot "+q.decision.releaseLotId:""}</p>}</div>)}</div>):<p>No quarantined transfer lots.</p>}
 {(data.commandsEnabled||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}><label>Action<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={action} disabled={disabled} onChange={e=>{setAction(e.target.value);setConfirmed(false)}}><option value="request">Request custody resolution</option>{role==="admin"&&<option value="decide">Independent review</option>}</select></label>
 {action==="request"?<><label>Held batch<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required disabled={disabled} value={dispositionId} onChange={e=>{setDisposition(e.target.value);setResolution("dispose")}}><option value="">Select held batch</option>{available.map(x=><option key={x.dispositionId} value={x.dispositionId}>{x.lotNumber} · {x.heldQuantity}</option>)}</select></label><label>Resolution<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={resolution} disabled={disabled} onChange={e=>setResolution(e.target.value)}><option value="dispose">Record verified disposal</option>{selected?.releaseEligible&&<option value="release">Release independently verified safe stock</option>}</select></label></>:<><label>Pending request<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={requestId} disabled={disabled} onChange={e=>setRequest(e.target.value)}><option value="">Select request</option>{pending.map(q=><option key={q.id} value={q.id}>{q.lotNumber} · {q.action} · {q.reference}</option>)}</select></label><label>Decision<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={outcome} disabled={disabled} onChange={e=>setOutcome(e.target.value)}><option value="approved">Approve verified evidence</option><option value="rejected">Reject</option></select></label></>}
 <label>Evidence reference<Input required maxLength={128} value={reference} disabled={disabled} onChange={e=>setReference(e.target.value)}/></label><label>Physical inspection or disposal evidence<Textarea required minLength={8} maxLength={500} value={note} disabled={disabled} onChange={e=>setNote(e.target.value)}/></label>
 <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm genuine physical evidence and the applicable food safety/disposal procedure.</label><Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Record custody evidence"}</Button></form>}</>}
 </section>;
}

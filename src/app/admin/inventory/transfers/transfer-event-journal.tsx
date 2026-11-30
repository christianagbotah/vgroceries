"use client";
import {useState,useRef} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatTransferMoney,type InternalTransferRow} from "../../../../../packages/contracts/src/internal-transfers";
import {transferEventCommandSchema,type TransferEventWorkspace} from "../../../../../packages/contracts/src/transfer-event-journal";
export function TransferEventJournalPanel({row}:{row:InternalTransferRow}){
 const [data,setData]=useState<TransferEventWorkspace|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [action,setAction]=useState("submit_event"),[journalId,setJournal]=useState(""),[periodId,setPeriod]=useState(""),[postingOn,setPosting]=useState(""),[outcome,setOutcome]=useState("approved");
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false);
 const lock=useRef(false),retry=useRef<{body:unknown;key:string}|null>(null);
 const next=data?.sources.find(s=>!s.activeJournalId),latest=data?[...data.sources].reverse().find(s=>s.activeJournalId):undefined;
 const latestJournal=data?.journals.find(j=>j.id===latest?.activeJournalId);
 const pending=data?.journals.filter(j=>!j.decision&&j.requestedBy!==data.actorId)??[];
 const hasPending=data?.journals.some(j=>!j.decision),disabled=busy||uncertain;
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferEventJournal(row.id));}catch(e){setError(e instanceof Error?e.message:"Event evidence unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&(!data?.commandsEnabled||data.aggregateAccountingExists)))return;
  if(!retry.current){
   const details=action==="submit_event"?{eventKey:next?.eventKey,periodId:next?.periodId}:action==="submit_reversal"?{journalId:latest?.activeJournalId,periodId,postingOn}:{journalId,outcome};
   const parsed=transferEventCommandSchema.safeParse({action,...details,reference,note,confirmed});
   if(!parsed.success){setError("Select eligible source or reversal and confirm the actual evidence.");return;}retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferEventJournalCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setConfirmed(false);setReference("");setNote("");}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Retry unchanged request to reconcile outcome.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-lg border p-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Cross-period transfer event journals</h2><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void load()}>{data?"Refresh event evidence":"Load event accounting evidence"}</Button></div>
 <p className="text-xs text-muted-foreground">Dispatch, receipt and disposition are recognized in their actual approved periods using an independently mapped in-transit clearing account. This is separate from aggregate closed-transfer accounting; neither workflow moves funds. Subsequent quarantine custody accounting is separate.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {data&&<>{data.aggregateAccountingExists&&<p className="rounded border p-2">Aggregate accounting evidence exists. Event posting is unavailable for this transfer.</p>}{!data.commandsEnabled&&<p className="rounded border p-2">Event commands are disabled. Evidence is read-only.</p>}
 <div className="grid gap-2 sm:grid-cols-2"><div className="rounded border p-2">Physical in transit <strong>{formatTransferMoney(data.physicalTransitMinor)}</strong></div><div className="rounded border p-2">Posted clearing balance <strong>{formatTransferMoney(data.postedTransitMinor)}</strong></div></div>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Event</th><th className="text-left">Date</th><th className="text-right">Original value</th><th className="text-left">Accounting status</th></tr></thead><tbody>{data.sources.map(s=><tr key={s.eventKey} className="border-b"><td>{s.kind}</td><td>{s.postingOn}</td><td className="text-right">{formatTransferMoney(s.valueMinor)}</td><td>{s.activeJournalId?"Recognized":s.periodId?"Unposted":"No approved open clearing period"}</td></tr>)}</tbody></table></div>
 <h3 className="font-medium">Immutable journal evidence</h3>{data.journals.map(j=><div key={j.id} className="space-y-2 rounded border p-2"><p>{j.kind} · {j.postingOn} · {j.decision?.outcome??"Awaiting independent review"} · {j.reference}</p><p className="break-words">{j.note}</p><table className="w-full text-xs"><thead><tr><th className="text-left">Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead><tbody>{j.lines.map(l=><tr key={l.role}><td>{l.accountCode} · {l.role}</td><td className="text-right">{formatTransferMoney(l.debitMinor)}</td><td className="text-right">{formatTransferMoney(l.creditMinor)}</td></tr>)}</tbody></table>{j.decision&&<p>Review: {j.decision.reference} · {j.decision.note}</p>}</div>)}
 {((data.commandsEnabled&&!data.aggregateAccountingExists)||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
 <label>Action<select className="mt-1 block h-10 w-full rounded border bg-background px-2" disabled={disabled} value={action} onChange={e=>{setAction(e.target.value);setConfirmed(false);}}><option value="submit_event">Request next source event</option><option value="submit_reversal">Reverse latest active event</option><option value="decide">Independent journal decision</option></select></label>
 {action==="submit_event"?<p>{next&&next.periodId&&!hasPending?"Next: "+next.kind+" · "+next.postingOn+" · "+formatTransferMoney(next.valueMinor):"No eligible next event. Review pending requests or configure actual approved clearing period."}</p>:action==="submit_reversal"?<><p>{latestJournal&&latestJournal.totalMinor!=="0"&&!hasPending?"Latest recognized: "+latestJournal.reference:"No eligible reversal."}</p><label>Open period<select required className="mt-1 block h-10 w-full rounded border bg-background px-2" disabled={disabled} value={periodId} onChange={e=>setPeriod(e.target.value)}><option value="">Select</option>{data.periods.map(p=><option key={p.id} value={p.id}>{p.from} to {p.to} · {p.clearingAccount}</option>)}</select></label><label>Reversal date<Input type="date" required disabled={disabled} value={postingOn} onChange={e=>setPosting(e.target.value)}/></label></>:<><label>Pending request<select required className="mt-1 block h-10 w-full rounded border bg-background px-2" disabled={disabled} value={journalId} onChange={e=>setJournal(e.target.value)}><option value="">Select</option>{pending.map(j=><option key={j.id} value={j.id}>{j.reference} · {formatTransferMoney(j.totalMinor)}</option>)}</select></label><label>Decision<select className="mt-1 block h-10 w-full rounded border bg-background px-2" disabled={disabled} value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="approved">Approve independently verified source</option><option value="rejected">Reject</option></select></label></>}
 <label>Evidence reference<Input required maxLength={128} disabled={disabled} value={reference} onChange={e=>setReference(e.target.value)}/></label><label>Accounting evidence<Textarea required minLength={8} maxLength={500} disabled={disabled} value={note} onChange={e=>setNote(e.target.value)}/></label>
 <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm actual source and chart evidence; no external payment or GL entry is created.</label>
 <Button type="submit" disabled={busy||(!uncertain&&(!confirmed||(action==="submit_event"&&(!next?.periodId||hasPending))||(action==="submit_reversal"&&(!latestJournal||latestJournal.totalMinor==="0"||hasPending))||(action==="decide"&&!journalId)))}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Record event journal evidence"}</Button>
 </form>}</>}
 </section>;
}

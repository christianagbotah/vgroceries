"use client";
import {useState,useRef} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatTransferMoney,type InternalTransferRow} from "../../../../../packages/contracts/src/internal-transfers";
import {transferCustodyJournalCommandSchema,type TransferCustodyJournalWorkspace} from "../../../../../packages/contracts/src/transfer-custody-journal";

export function TransferCustodyJournalPanel({row}:{row:InternalTransferRow}){
 const [data,setData]=useState<TransferCustodyJournalWorkspace|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false);
 const [action,setAction]=useState("submit"),[selected,setSelected]=useState(""),[periodId,setPeriod]=useState(""),[postingOn,setPosting]=useState(""),[outcome,setOutcome]=useState("approved");
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false);
 const lock=useRef(false),retry=useRef<{body:unknown;key:string}|null>(null);
 const eligible=data?.sources.filter(s=>s.admissionId&&s.periodId&&!s.activeJournalId)??[];
 const reversible=data?.journals.filter(j=>j.totalMinor!=="0"&&data.sources.some(s=>s.activeJournalId===j.id))??[];
 const pending=data?.journals.filter(j=>!j.decision&&j.requestedBy!==data.actorId)??[];
 const hasPending=data?.journals.some(j=>!j.decision),disabled=busy||uncertain;
 async function load(){if(lock.current||retry.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferCustodyJournal(row.id));}catch(e){setError(e instanceof Error?e.message:"Custody accounting unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&!data?.commandsEnabled))return;
  if(!retry.current){
   const detail=action==="submit"?{custodyDecisionId:selected,periodId:eligible.find(s=>s.custodyDecisionId===selected)?.periodId}:action==="reverse"?{journalId:selected,periodId,postingOn}:{journalId:selected,outcome};
   const parsed=transferCustodyJournalCommandSchema.safeParse({action,...detail,reference,note,confirmed});
   if(!parsed.success){setError("Select eligible evidence and confirm the actual accounting source.");return;}
   retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferCustodyJournalCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setConfirmed(false);setReference("");setNote("");setSelected("");}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Retry the unchanged command to reconcile its outcome.");}
  finally{lock.current=false;setBusy(false);}
 }
 const choices=action==="submit"?eligible.map(s=>({id:s.custodyDecisionId,label:s.action+" · "+s.resolvedOn+" · "+formatTransferMoney(s.nominalMinor)})):action==="reverse"?reversible.map(j=>({id:j.id,label:j.reference+" · "+formatTransferMoney(j.totalMinor)})):pending.map(j=>({id:j.id,label:j.reference+" · "+formatTransferMoney(j.totalMinor)}));
 return <section className="space-y-3 rounded-lg border p-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Post-closure quarantine custody accounting</h2><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={()=>void load()}>{data?"Refresh custody accounting":"Load custody accounting"}</Button></div>
 <p className="text-xs text-muted-foreground">Recognition uses the original quarantine nominal debit, not dispatch rounding. Release credits quarantine and debits saleable inventory; disposal debits loss. No external GL entry or payment is created.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {data&&<>{!data.commandsEnabled&&<p className="rounded border p-2">Custody accounting commands are disabled. Read-only evidence.</p>}
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Resolution</th><th className="text-left">Date</th><th className="text-right">Nominal value</th><th className="text-left">Accounting</th></tr></thead><tbody>{data.sources.map(s=><tr key={s.custodyDecisionId} className="border-b"><td>{s.action}</td><td>{s.resolvedOn}</td><td className="text-right">{formatTransferMoney(s.nominalMinor)}</td><td>{s.activeJournalId?"Recognized":!s.admissionId?"Active admission required":!s.periodId?"Approved open period required":"Eligible for review"}</td></tr>)}</tbody></table>{!data.sources.length&&<p className="text-sm">No approved custody resolutions.</p>}</div>
 {data.journals.map(j=><div className="rounded border p-2 space-y-2" key={j.id}><p>{j.kind} · {j.postingOn} · {j.decision?.outcome??"Awaiting independent review"} · {j.reference}</p><p className="break-words">{j.note}</p><table className="w-full text-xs"><thead><tr><th className="text-left">Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead><tbody>{j.lines.map(l=><tr key={l.role}><td>{l.accountCode} · {l.role}</td><td className="text-right">{formatTransferMoney(l.debitMinor)}</td><td className="text-right">{formatTransferMoney(l.creditMinor)}</td></tr>)}</tbody></table>{j.decision&&<p>Review: {j.decision.reference} · {j.decision.note}</p>}</div>)}
 {(data.commandsEnabled||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
 <label>Action<select aria-label="Action" className="mt-1 block h-10 w-full rounded border bg-background px-2" value={action} disabled={disabled} onChange={e=>{setAction(e.target.value);setSelected("");setConfirmed(false);}}><option value="submit">Request recognition</option><option value="reverse">Request reversal</option><option value="decide">Independent decision</option></select></label>
 <label>Source or journal<select aria-label="Source or journal" className="mt-1 block h-10 w-full rounded border bg-background px-2" required disabled={disabled} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select</option>{choices.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
 {action==="reverse"&&<><label>Open period<select aria-label="Open period" className="mt-1 block h-10 w-full rounded border bg-background px-2" required disabled={disabled} value={periodId} onChange={e=>setPeriod(e.target.value)}><option value="">Select</option>{data.periods.map(p=><option key={p.id} value={p.id}>{p.from} to {p.to}</option>)}</select></label><label>Reversal date<Input aria-label="Reversal date" type="date" required disabled={disabled} value={postingOn} onChange={e=>setPosting(e.target.value)}/></label></>}
 {action==="decide"&&<label>Decision<select aria-label="Decision" className="mt-1 block h-10 w-full rounded border bg-background px-2" value={outcome} disabled={disabled} onChange={e=>setOutcome(e.target.value)}><option value="approved">Approve independently verified evidence</option><option value="rejected">Reject</option></select></label>}
 <label>Evidence reference<Input aria-label="Evidence reference" required maxLength={128} value={reference} disabled={disabled} onChange={e=>setReference(e.target.value)}/></label><label>Accounting evidence<Textarea aria-label="Accounting evidence" required minLength={8} maxLength={500} value={note} disabled={disabled} onChange={e=>setNote(e.target.value)}/></label>
 <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the actual source and chart evidence.</label>
 <Button type="submit" disabled={busy||(!uncertain&&(!confirmed||!selected||(action!=="decide"&&hasPending)))}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Record custody accounting evidence"}</Button>
 </form>}</>}
 </section>;
}

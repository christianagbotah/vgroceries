"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps} from "@/services/client";
import {formatTransferMoney,type InternalTransferRow} from "../../../../../packages/contracts/src/internal-transfers";
import {transferAccountingRoles,transferJournalCommandSchema,type TransferJournalWorkspace} from "../../../../../packages/contracts/src/transfer-journal";
const labels={sourceInventory:"Source inventory",destinationInventory:"Destination saleable inventory",quarantineInventory:"Destination quarantine inventory",inventoryLoss:"Inventory loss expense",inventoryRounding:"Inventory rounding adjustment"};
type Action="submit_period"|"decide_period"|"close_period"|"submit_journal"|"submit_reversal"|"decide_journal";
const actions:Record<Action,string>={submit_period:"Submit chart mapping and accounting period",decide_period:"Review chart mapping",close_period:"Close accounting period",submit_journal:"Request closed-transfer posting",submit_reversal:"Request reversal of original journal",decide_journal:"Independently review journal"};
export function TransferJournalPanel({row}:{row:InternalTransferRow}){
 const [data,setData]=useState<TransferJournalWorkspace|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [action,setAction]=useState<Action>("submit_period"),[from,setFrom]=useState(""),[to,setTo]=useState(""),[postingOn,setPostingOn]=useState(""),[periodId,setPeriod]=useState(""),[journalId,setJournal]=useState(""),[originalId,setOriginal]=useState(""),[outcome,setOutcome]=useState("approved");
 const [accounts,setAccounts]=useState({sourceInventory:"",destinationInventory:"",quarantineInventory:"",inventoryLoss:"",inventoryRounding:""}),[clearing,setClearing]=useState("");
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false);
 const lock=useRef(false),retry=useRef<{body:unknown;key:string}|null>(null);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{setData(await apiOps.transferJournal(row.id));}catch(e){setError(e instanceof Error?e.message:"Accounting evidence unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&!data?.commandsEnabled))return;
  if(!retry.current){
   const details=action==="submit_period"?{from,to,accounts:{...accounts,...(clearing.trim()?{inventoryInTransit:clearing.trim()}:{})}}:action==="decide_period"?{periodId,outcome}:action==="close_period"?{periodId}:action==="submit_journal"?{periodId,postingOn}:action==="submit_reversal"?{periodId,originalId,postingOn}:{journalId,outcome};
   const parsed=transferJournalCommandSchema.safeParse({action,...details,reference,note,confirmed});
   if(!parsed.success){setError("Complete valid evidence, dates, selections and confirmation.");return;}
   retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{setData(await apiOps.transferJournalCommand(row.id,retry.current.body,retry.current.key));retry.current=null;setUncertain(false);setReference("");setNote("");setConfirmed(false);}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Retry the unchanged request to reconcile its outcome.");}
  finally{lock.current=false;setBusy(false);}
 }
 const disabled=busy||uncertain,periods=data?.periods??[],journals=data?.journals??[];
 const pending=periods.filter(p=>!p.decision&&p.requestedBy!==data?.actorId),open=periods.filter(p=>p.decision?.outcome==="approved"&&!p.closure);
 const originals=journals.filter(j=>j.kind==="original"&&j.decision?.outcome==="approved"&&j.totalMinor!=="0"&&!journals.some(r=>r.reversalOfId===j.id&&r.decision?.outcome==="approved"));
 const journalPending=journals.filter(j=>!j.decision&&j.requestedBy!==data?.actorId);
 const availablePeriods=action==="decide_period"?pending:action==="close_period"?open.filter(p=>p.requestedBy!==data?.actorId):open;
 return <section className="space-y-3 rounded-lg border p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Inter-branch accounting journal</h2><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void load()}>{data?"Refresh journal":"Load accounting evidence"}</Button></div>
  <p className="text-xs text-muted-foreground">Internal balanced subledger only. Use actual accountant-approved account codes. No external general-ledger entry, transfer of funds, supplier payable or sales tax is generated. Original postings require dispatch and closure in the same approved period.</p>
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {data&&<>
   {!data.commandsEnabled&&<p className="rounded border p-2">Accounting commands are disabled. Existing evidence is read-only.</p>}
   <h3 className="font-medium">Branch-pair accounting periods</h3>
   {periods.length?periods.map(p=><div key={p.id} className="rounded border p-2"><p className="font-medium">{p.from} to {p.to} · {p.closure?"Closed":p.decision?.outcome??"Awaiting review"} · {p.reference}</p><dl className="grid grid-cols-1 gap-1 sm:grid-cols-2">{transferAccountingRoles.map(role=><div key={role}><dt className="text-xs text-muted-foreground">{labels[role]}</dt><dd>{p.accounts[role]}</dd></div>)}{p.accounts.inventoryInTransit&&<div><dt className="text-xs text-muted-foreground">Inventory in transit</dt><dd>{p.accounts.inventoryInTransit}</dd></div>}</dl><p className="break-words">{p.note}</p>{p.decision&&<p>Review: {p.decision.reference} · {p.decision.note}</p>}</div>):<p className="text-muted-foreground">No accounting mappings recorded for this branch pair.</p>}
   <h3 className="font-medium">Journal history</h3>
   {journals.length?journals.map(j=><div className="space-y-2 rounded border p-2" key={j.id}><p className="font-medium">{j.kind==="original"?"Original":"Reversal"} · {j.postingOn} · {j.decision?.outcome==="approved"?(j.lines.length?"Posted internally":"Zero-value evidence recorded"):j.decision?.outcome??"Awaiting review"} · {j.reference}</p><p>{j.note}</p>{j.lines.length?<div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="text-left">Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead><tbody>{j.lines.map(l=><tr key={l.role}><td>{l.accountCode} · {labels[l.role]}</td><td className="text-right">{formatTransferMoney(l.debitMinor)}</td><td className="text-right">{formatTransferMoney(l.creditMinor)}</td></tr>)}</tbody><tfoot><tr><th className="text-left">Total</th><th className="text-right">{formatTransferMoney(j.totalMinor)}</th><th className="text-right">{formatTransferMoney(j.totalMinor)}</th></tr></tfoot></table></div>:<p>No monetary lines.</p>}{j.decision&&<p>Review: {j.decision.reference} · {j.decision.note}</p>}</div>):<p className="text-muted-foreground">No journal requests recorded.</p>}
   {(data.commandsEnabled||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
    <label className="block">Action<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={action} disabled={disabled} onChange={e=>{setAction(e.target.value as Action);setPeriod("");setJournal("");setOriginal("");setConfirmed(false);}}>{(Object.keys(actions) as Action[]).filter(a=>data.closed||!["submit_journal","submit_reversal"].includes(a)).map(a=><option key={a} value={a}>{actions[a]}</option>)}</select></label>
    {action==="submit_period"?<><div className="grid gap-2 sm:grid-cols-2"><label>From<Input type="date" required value={from} disabled={disabled} onChange={e=>setFrom(e.target.value)}/></label><label>To<Input type="date" required value={to} disabled={disabled} onChange={e=>setTo(e.target.value)}/></label></div><div className="grid gap-2 sm:grid-cols-2">{transferAccountingRoles.map(role=><label key={role}>{labels[role]}<Input required maxLength={64} value={accounts[role]} disabled={disabled} onChange={e=>setAccounts(p=>({...p,[role]:e.target.value}))}/></label>)}</div><label>Inventory in transit clearing account (optional for event accounting)<Input maxLength={64} value={clearing} disabled={disabled} onChange={e=>setClearing(e.target.value)} /></label></>:action==="decide_journal"?<label className="block">Journal request<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={journalId} disabled={disabled} onChange={e=>setJournal(e.target.value)}><option value="">Select pending journal</option>{journalPending.map(j=><option key={j.id} value={j.id}>{j.reference} · {j.kind} · {formatTransferMoney(j.totalMinor)}</option>)}</select></label>:<label className="block">Accounting period<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={periodId} disabled={disabled} onChange={e=>setPeriod(e.target.value)}><option value="">Select period</option>{availablePeriods.map(p=><option key={p.id} value={p.id}>{p.reference} · {p.from} to {p.to}</option>)}</select></label>}
    {action==="submit_reversal"&&<label className="block">Original approved journal<select className="mt-1 block h-10 w-full rounded border bg-background px-2" required value={originalId} disabled={disabled} onChange={e=>setOriginal(e.target.value)}><option value="">Select original journal</option>{originals.map(j=><option key={j.id} value={j.id}>{j.reference} · {formatTransferMoney(j.totalMinor)}</option>)}</select></label>}
    {(action==="submit_journal"||action==="submit_reversal")&&<label>Posting date<Input type="date" required value={postingOn} disabled={disabled} onChange={e=>setPostingOn(e.target.value)}/></label>}
    {(action==="decide_journal"||action==="decide_period")&&<label className="block">Decision<select className="mt-1 block h-10 w-full rounded border bg-background px-2" value={outcome} disabled={disabled} onChange={e=>setOutcome(e.target.value)}><option value="approved">Approve independently verified evidence</option><option value="rejected">Reject</option></select></label>}
    <label>Evidence reference<Input required maxLength={128} value={reference} disabled={disabled} onChange={e=>setReference(e.target.value)}/></label>
    <label>Accounting notes<Textarea required minLength={8} maxLength={500} value={note} disabled={disabled} onChange={e=>setNote(e.target.value)}/></label>
    <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm genuine accountant-approved mappings and source evidence; approval creates an internal journal only.</label>
    <Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Record accounting evidence"}</Button>
   </form>}
  </>}
 </section>;
}

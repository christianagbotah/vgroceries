"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {apiOps} from "@/services/client";
import {closeInternalTransferSchema,formatTransferMoney,type InternalTransferRow,type TransferOptions} from "../../../../../packages/contracts/src/internal-transfers";
export function TransferCloseAction({row,options,onReload}:{row:InternalTransferRow;options:TransferOptions;onReload:()=>void|Promise<unknown>}){
 const [open,setOpen]=useState(false),[reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false);
 const lock=useRef(false),retry=useRef<{key:string;body:unknown}|null>(null);
 const eligible=options.role==="admin"&&row.closureCommandsEnabled&&(row.receiptProgress?.state==="fully_received_pending_close"||row.receiptProgress?.state==="fully_accounted_pending_close")&&!row.closure;
 if(!eligible&&!open)return null;
 function begin(){setReference("");setNote("");setConfirmed(false);setError("");setUncertain(false);retry.current=null;setOpen(true);}
 async function save(){
  if(lock.current||(!eligible&&!retry.current))return;
  const parsed=closeInternalTransferSchema.safeParse({version:4,closeReference:reference,reviewNote:note,confirmedReconciliation:confirmed});
  if(!retry.current){if(!parsed.success){setError("Complete the reconciliation evidence.");return;}retry.current={key:crypto.randomUUID(),body:parsed.data};}
  lock.current=true;setBusy(true);setError("");
  try{await apiOps.closeInternalTransfer(row.id,retry.current.body,retry.current.key);setOpen(false);await onReload();}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Closure outcome unknown.")+" Retry the same request or review the saved transfer.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <><Button size="sm" onClick={begin} disabled={!eligible}>Reconcile and close transfer</Button><Dialog open={open} onOpenChange={v=>{if(!v&&!lock.current)setOpen(false)}}><DialogContent><DialogHeader><DialogTitle>Independent transfer closure</DialogTitle><DialogDescription>Confirm original dispatch, signed saleable receipts and approved quarantine/loss dispositions reconcile to {formatTransferMoney(row.dispatch?.totalValueMinor??"0")}. No stock movement or financial posting is created.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><label className="block text-sm">Reconciliation reference<Input value={reference} maxLength={128} required disabled={busy||uncertain} onChange={e=>setReference(e.target.value)}/></label><label className="block text-sm">Independent review note<Textarea value={note} maxLength={500} required disabled={busy||uncertain} onChange={e=>setNote(e.target.value)}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy||uncertain} onChange={e=>setConfirmed(e.target.checked)}/> I independently checked original quantities, signed receipts, approved dispositions and carrying values.</label>{error&&<p role="alert" className="text-destructive text-sm">{error}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy||(!uncertain&&(!eligible||!confirmed||note.trim().length<8))}>{busy?"Saving…":uncertain?"Retry same closure":"Confirm closure"}</Button></DialogFooter></form></DialogContent></Dialog></>;
}

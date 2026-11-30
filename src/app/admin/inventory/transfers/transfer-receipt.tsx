"use client";
import {useRef,useState} from "react";
import {apiOps} from "@/services/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {receiveInternalTransferSchema,type InternalTransferRow,type TransferOptions} from "../../../../../packages/contracts/src/internal-transfers";
export function TransferReceiptAction({row,options,onReload}:{row:InternalTransferRow;options:TransferOptions;onReload:()=>Promise<void>}){
 const [open,setOpen]=useState(false),[quantities,setQuantities]=useState<Record<string,string>>({}),[reference,setReference]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false),retry=useRef<{body:unknown;key:string}|null>(null);
 const [uncertain,setUncertain]=useState(false);
 const eligible=!!row.receiptCommandsEnabled&&row.status==="in_transit"&&!!row.receiptProgress&&row.receiptProgress.state!=="fully_received_pending_close"&&row.receiptProgress.state!=="closed"&&(options.role==="admin"||options.locations.some(l=>l.id===row.destinationId));
 if(!eligible&&!open)return null;
 const lots=row.dispatch?.lots.filter(l=>row.receiptProgress?.lots.some(p=>p.dispatchLotId===l.id&&Number(p.remainingQuantity)>0))??[];
 function begin(){setQuantities({});setReference("");setNote("");setConfirmed(false);setError("");retry.current=null;setUncertain(false);setOpen(true);}
 async function save(){
  if(lock.current||(!eligible&&!retry.current))return;
  if(!retry.current){
  const parsed=receiveInternalTransferSchema.safeParse({receiptReference:reference,inspectionNote:note,confirmedPhysicalInspection:confirmed,lines:lots.filter(l=>quantities[l.id]?.trim()).map(l=>({dispatchLotId:l.id,quantity:quantities[l.id]}))});
  if(!parsed.success){setError("Enter actual inspected quantities, signed reference and inspection note.");return;}
  retry.current={body:parsed.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");
  try{await apiOps.receiveInternalTransfer(row.id,retry.current.body,retry.current.key);retry.current=null;setUncertain(false);setOpen(false);await onReload();}
  catch(e){setUncertain(true);setError((e instanceof Error?e.message:"Receipt outcome could not be verified.")+" Retry the same request or review the receipt progress before preparing a new one.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <><Button size="sm" onClick={begin} disabled={!eligible}>Record destination receipt</Button><Dialog open={open} onOpenChange={v=>{if(!v&&!lock.current)setOpen(false)}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>Record destination receipt</DialogTitle><DialogDescription>Accept only actual inspected, unexpired and undamaged goods against original dispatch lots. Accepted quantities become destination stock; unaccepted quantities remain in transit for discrepancy review. No financial journal is posted.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><label className="block text-sm">Signed receipt reference<Input value={reference} maxLength={128} required disabled={busy||uncertain} onChange={e=>setReference(e.target.value)}/></label><div className="space-y-2">{lots.map(l=>{const p=row.receiptProgress?.lots.find(x=>x.dispatchLotId===l.id);return <label className="grid grid-cols-[1fr_7rem] items-center gap-2 text-sm" key={l.id}><span>{l.lotNumber} · {l.variantId}<span className="block text-xs text-muted-foreground">Remaining: {p?.remainingQuantity}</span></span><Input inputMode="decimal" aria-label={"Accepted quantity for "+l.lotNumber} placeholder="Qty" value={quantities[l.id]??""} disabled={busy||uncertain} onChange={e=>setQuantities(x=>({...x,[l.id]:e.target.value}))}/></label>})}</div><label className="block text-sm">Physical inspection note<Textarea value={note} maxLength={500} required disabled={busy||uncertain} onChange={e=>setNote(e.target.value)}/></label><label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={confirmed} disabled={busy||uncertain} onChange={e=>setConfirmed(e.target.checked)}/> I independently inspected these goods and verified their actual quantity and condition at the destination.</label>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button variant="outline" type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy||(!uncertain&&(!eligible||!confirmed||note.trim().length<8))}>{busy?"Saving…":uncertain?"Retry same receipt":"Confirm inspected receipt"}</Button></DialogFooter></form></DialogContent></Dialog></>;
}

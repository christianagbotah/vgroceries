"use client";
import {useRef,useState} from "react";
import {api,ApiError} from "@/services/client";
import {supplierReturnRequestSchema,supplierReturnReasons,type MatchedReceiptHistoryRow,type ProcurementPoOutcome} from "@/services/contracts";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Button} from "@/components/ui/button";
import {useToast} from "@/hooks/use-toast";
export function SupplierReturnDialog({line,onClose,onSaved}:{line:MatchedReceiptHistoryRow["lines"][number];onClose:()=>void;onSaved:()=>void}){
 const [quantity,setQuantity]=useState(""),[reason,setReason]=useState<typeof supplierReturnReasons[number]>("damaged"),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false),retry=useRef<{hash:string;key:string}|null>(null),{toast}=useToast();
 async function save(){
  if(lock.current)return;
  const parsed=supplierReturnRequestSchema.safeParse({receiptLineId:line.id,quantity,reason,note,confirmedPhysicalInspection:confirmed});
  if(!parsed.success){setError("Enter a valid quantity, reason, inspection note and confirmation.");return;}
  const hash=JSON.stringify(parsed.data);if(retry.current?.hash!==hash)retry.current={hash,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError("");
  try{const r=await api<ProcurementPoOutcome>("admin.procurement.returns.create",{body:parsed.data,idempotencyKey:retry.current.key});if(!r.id||r.status!=="submitted"||r.version!==1)throw new ApiError("BAD_RESPONSE","Return request could not be verified.");toast({title:"Supplier return requested",description:"Independent approval required. No stock has been deducted."});onSaved();onClose();}
  catch(e){setError(e instanceof ApiError?e.message:"Return request could not be verified. Retry the same details.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <Dialog open onOpenChange={v=>{if(!v&&!lock.current)onClose()}}><DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Request supplier return</DialogTitle><DialogDescription>{line.sku} · {line.lotNumber} · {line.productName}. Current snapshot: {line.currentLot.quantity} {line.unit}; reserved: {line.currentLot.activeReservedQuantity}. Request and approval do not reserve or deduct stock.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><Label htmlFor="return-qty">Quantity ({line.unit})</Label><Input id="return-qty" inputMode="decimal" required value={quantity} disabled={busy} onChange={e=>setQuantity(e.target.value)}/><Label htmlFor="return-reason">Reason</Label><select id="return-reason" className="w-full h-9 rounded-md border bg-background px-3 text-sm" value={reason} disabled={busy} onChange={e=>setReason(e.target.value as typeof reason)}>{supplierReturnReasons.map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select><Label htmlFor="return-note">Physical inspection note</Label><Textarea id="return-note" required maxLength={500} minLength={8} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I inspected the original physical supplier lot and verified the requested quantity.</label>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy||!confirmed||note.trim().length<8}>{busy?"Submitting…":"Submit return request"}</Button></DialogFooter></form></DialogContent></Dialog>;
}

"use client";
import {useRef,useState} from "react";
import {api,ApiError} from "@/services/client";
import {supplierInvoiceEvidenceSchema,type MatchedReceiptHistoryRow,type SupplierInvoiceEvidenceOutcome} from "@/services/contracts";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Button} from "@/components/ui/button";
import {DateField} from "@/components/ui/date-field";
import {formatMoney,parseMoneyToMinor} from "@/lib/money";
import {useToast} from "@/hooks/use-toast";
export function SupplierInvoiceDialog({receipt,onClose,onSaved}:{receipt:MatchedReceiptHistoryRow;onClose:()=>void;onSaved:()=>void}){
 const [reference,setReference]=useState(""),[issuedOn,setIssuedOn]=useState(""),[dueOn,setDueOn]=useState(""),[amount,setAmount]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false),retry=useRef<{hash:string;key:string}|null>(null),{toast}=useToast();
 async function save(){
  if(lock.current)return;
  const parsed=supplierInvoiceEvidenceSchema.safeParse({reference,issuedOn,...(dueOn?{dueOn}:{}),amountMinor:parseMoneyToMinor(amount),note,confirmedSupplierInvoice:confirmed});
  if(!parsed.success||parsed.data.amountMinor!==receipt.matchedInvoiceMinor){setError("Enter the actual invoice details and exact matched amount. Discrepancies require separate reconciliation.");return;}
  const hash=JSON.stringify(parsed.data);if(retry.current?.hash!==hash)retry.current={hash,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError("");
  try{const r=await api<SupplierInvoiceEvidenceOutcome>("admin.procurement.purchases.invoice",{query:{id:receipt.id},body:parsed.data,idempotencyKey:retry.current.key});if(!r.id||r.status!=="recorded"||r.version!==1)throw new ApiError("BAD_RESPONSE","Invoice evidence could not be verified.");toast({title:"Supplier invoice matched",description:"Document evidence recorded. No payable or payment posted."});onSaved();onClose();}
  catch(e){setError(e instanceof ApiError?e.message:"Invoice evidence could not be verified. Retry the same details.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <Dialog open onOpenChange={v=>{if(!v&&!lock.current)onClose()}}><DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Match supplier invoice</DialogTitle><DialogDescription>{receipt.supplierName} · {receipt.deliveryReference}. Matched received value: {formatMoney(receipt.matchedInvoiceMinor)}. Single-receipt, exact-cost invoices only. No liability, journal or payment is posted.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><Label htmlFor="invoice-ref">Invoice reference</Label><Input id="invoice-ref" required maxLength={120} value={reference} disabled={busy} onChange={e=>setReference(e.target.value)}/><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="invoice-issued">Issue date</Label><DateField id="invoice-issued" required disabled={busy} value={issuedOn} onValueChange={setIssuedOn}/></div><div className="space-y-1"><Label htmlFor="invoice-due">Due date (optional)</Label><DateField id="invoice-due" min={issuedOn||undefined} disabled={busy} value={dueOn} onValueChange={setDueOn}/></div></div><Label htmlFor="invoice-amount">Actual invoice amount (₵)</Label><Input id="invoice-amount" inputMode="decimal" required value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/><Label htmlFor="invoice-note">Verification note</Label><Textarea id="invoice-note" required maxLength={500} minLength={8} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I verified the actual supplier invoice against the original purchase order and physical receipt.</label>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy||!confirmed||note.trim().length<8}>{busy?"Recording…":"Record matched invoice"}</Button></DialogFooter></form></DialogContent></Dialog>;
}

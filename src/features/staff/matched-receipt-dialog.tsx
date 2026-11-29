"use client";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import {DateField} from "@/components/ui/date-field";
import {useRef,useState} from "react";
import {api,ApiError} from "@/services/client";
import {matchedPurchaseReceiptSchema,type MatchedPurchaseReceiptOutcome,type ProcurementPoRow} from "@/services/contracts";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {useToast} from "@/hooks/use-toast";
import {formatMoney} from "@/lib/money";
type Lot={variantId:string;quantity:string;lotNumber:string;expiryDate:string;quarantine:boolean};
export function MatchedReceiptDialog({order,onClose,onSaved}:{order:ProcurementPoRow;onClose:()=>void;onSaved:()=>void}){
 const {toast}=useToast();
 const available=order.lines.filter(l=>Number(l.remainingQuantity)>0);
 const [lines,setLines]=useState<Lot[]>(()=>[{variantId:available[0]?.variantId??"",quantity:"",lotNumber:"",expiryDate:"",quarantine:false}]);
 const [reference,setReference]=useState(""),[note,setNote]=useState(""),[inspected,setInspected]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false),retry=useRef<{fingerprint:string;key:string}|null>(null);
 function change(i:number,patch:Partial<Lot>){setLines(xs=>xs.map((l,j)=>i===j?{...l,...patch}:l));}
 async function save(){
  if(lock.current)return;
  const parsed=matchedPurchaseReceiptSchema.safeParse({orderId:order.id,version:order.version,deliveryReference:reference,note,inspected,lines:lines.map(l=>({...l,expiryDate:l.expiryDate||null}))});
  if(!parsed.success){setError("Enter a valid delivery reference, inspected lots, positive quantities and inspection confirmation.");return;}
  const fingerprint=JSON.stringify(parsed.data);
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError("");
  try{
   const result=await api<MatchedPurchaseReceiptOutcome>("admin.procurement.purchases.receive",{body:parsed.data,idempotencyKey:retry.current.key});
   if(!result.receiptId||result.orderId!==order.id||result.version!==order.version+1||!["partial","complete"].includes(result.receivingStatus))throw new ApiError("BAD_RESPONSE","Receipt result could not be verified. Retry the same data.");
   toast({title:result.receivingStatus==="complete"?"Purchase order fully received":"Partial receipt recorded",description:result.quarantinedLots+" lot(s) held from sale."});onSaved();
  }catch(e){setError(e instanceof ApiError?e.message:"Receipt outcome could not be confirmed. Retry the same data or refresh before proceeding.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <Dialog open onOpenChange={v=>{if(!v&&!lock.current)onClose();}}><DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Receive supplier goods</DialogTitle><DialogDescription>{order.reference} · {order.supplierName} · {order.locationName}. Only physically received goods should be entered. Costs are fixed to the approved purchase order; expired and marked lots are quarantined.</DialogDescription></DialogHeader>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
 <div><Label htmlFor="matched-reference">Supplier delivery reference</Label><Input id="matched-reference" required maxLength={120} value={reference} disabled={busy} onChange={e=>setReference(e.target.value)}/></div>
 {lines.map((l,i)=>{const item=available.find(v=>v.variantId===l.variantId);return <fieldset key={i} className="rounded-lg border p-3 space-y-2"><legend className="px-1 text-sm font-medium">Physical lot {i+1}</legend><Label htmlFor={"matched-item-"+i}>Approved item</Label><SearchableDropdown id={"matched-item-"+i} className="w-full rounded-md border bg-background p-2 text-sm" required disabled={busy} value={l.variantId} onValueChange={e=>change(i,{variantId:e})}>{available.map(v=><option key={v.variantId} value={v.variantId}>{v.productName} · {v.variantName} ({v.unit})</option>)}</SearchableDropdown>{item&&<p className="text-xs text-muted-foreground">Remaining {item.remainingQuantity} {item.unit} · approved unit cost {formatMoney(item.unitCostMinor)}</p>}
 <div className="grid gap-2 sm:grid-cols-3"><div><Label htmlFor={"matched-qty-"+i}>Received quantity</Label><Input id={"matched-qty-"+i} inputMode="decimal" required maxLength={12} value={l.quantity} disabled={busy} onChange={e=>change(i,{quantity:e.target.value})}/></div><div><Label htmlFor={"matched-lot-"+i}>Lot number</Label><Input id={"matched-lot-"+i} required maxLength={120} value={l.lotNumber} disabled={busy} onChange={e=>change(i,{lotNumber:e.target.value})}/></div><div><Label htmlFor={"matched-expiry-"+i}>Expiry (if applicable)</Label><DateField id={"matched-expiry-"+i} type="date" value={l.expiryDate} disabled={busy} onValueChange={e=>change(i,{expiryDate:e})}/></div></div>
 <div className="flex flex-wrap justify-between gap-2"><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={l.quarantine} disabled={busy} onChange={e=>change(i,{quarantine:e.target.checked})}/> Hold this lot from sale (quarantine)</label><Button type="button" size="sm" variant="outline" disabled={busy||lines.length===1} onClick={()=>setLines(xs=>xs.filter((_,j)=>i!==j))}>Remove lot</Button></div></fieldset>})}
 <Button type="button" variant="outline" disabled={busy||lines.length>=50} onClick={()=>setLines(xs=>[...xs,{variantId:available[0]?.variantId??"",quantity:"",lotNumber:"",expiryDate:"",quarantine:false}])}>Add another lot</Button>
 <div><Label htmlFor="matched-note">Inspection / delivery note</Label><Textarea id="matched-note" required maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></div><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={inspected} disabled={busy} onChange={e=>setInspected(e.target.checked)}/> I physically checked these quantities, lot identifiers and expiry information.</label>
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy||!inspected}>{busy?"Receiving…":"Confirm physical receipt"}</Button></DialogFooter>
 </form></DialogContent></Dialog>;
}

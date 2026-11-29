"use client";
import {formatGhanaDate,formatGhanaDateTime} from "@/lib/ghana-date";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import {DateField} from "@/components/ui/date-field";
import {useRef,useState} from "react";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {procurementPoCreateSchema,procurementPoActionSchema,procurementPoStatuses,procurementTransmissionChannels,type ProcurementPoStatus,type ProcurementPoRow,type ProcurementPoPage,type ProcurementPoOptions,type ProcurementPoOutcome} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {useToast} from "@/hooks/use-toast";
import {formatMoney} from "@/lib/money";
import {MatchedReceiptDialog} from "@/features/staff/matched-receipt-dialog";
import {Boxes,Plus,Trash2} from "lucide-react";
type Line={key:string;variantId:string;label:string;quantity:string;cost:string};
type Draft={supplierId:string;supplierLabel:string;expectedOn:string;note:string;lines:Line[]};
type Status="all"|ProcurementPoStatus;
type Action="submit"|"approve"|"reject"|"cancel"|"record_sent";
const blankLine=():Line=>({key:crypto.randomUUID(),variantId:"",label:"",quantity:"",cost:""});
const blank=():Draft=>({supplierId:"",supplierLabel:"",expectedOn:"",note:"",lines:[blankLine()]});
function lineTotal(line:Line):number|null{if(!/^\d{1,7}(\.\d{1,3})?$/.test(line.quantity))return null;const cost=minor(line.cost);if(!Number.isSafeInteger(cost)||cost<0)return null;const [whole,fraction=""]=line.quantity.split(".");const q=BigInt(whole)*BigInt(1000)+BigInt(fraction.padEnd(3,"0"));const total=(q*BigInt(cost)+BigInt(500))/BigInt(1000);return total<=BigInt(2147483647)?Number(total):null;}
function minor(text:string){if(!/^\d{1,7}(\.\d{1,2})?$/.test(text))return NaN;const [whole,fraction=""]=text.split(".");return Number(whole)*100+Number(fraction.padEnd(2,"0"));}
export function VerifiedPurchaseOrders(){
 const {toast}=useToast(),[status,setStatus]=useState<Status>("all"),[q,setQ]=useState(""),[search,setSearch]=useState(""),[page,setPage]=useState(1);
 const [editing,setEditing]=useState<ProcurementPoRow|null>(null),[open,setOpen]=useState(false),[form,setForm]=useState<Draft>({supplierId:"",supplierLabel:"",expectedOn:"",note:"",lines:[{key:"initial",variantId:"",label:"",quantity:"",cost:""}]}),[action,setAction]=useState<{row:ProcurementPoRow;kind:Action}|null>(null),[reason,setReason]=useState("");
 const [channel,setChannel]=useState<(typeof procurementTransmissionChannels)[number]>("email"),[transmissionReference,setTransmissionReference]=useState(""),[sentAt,setSentAt]=useState(""),[confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false),[failure,setFailure]=useState("");
 const [receiving,setReceiving]=useState<ProcurementPoRow|null>(null);
 const lock=useRef(false),retry=useRef<{fingerprint:string;key:string}|null>(null);
 const {data,loading,error,reload}=useApiData(async()=>{
   const r=await api<ProcurementPoPage>("admin.procurement.purchases.list",{query:{status,q,page}});
   if(r.page!==page||r.q!==q||r.status!==status||!Array.isArray(r.rows))throw new ApiError("BAD_RESPONSE","Could not verify purchase orders.");
   return r;
 },[status,q,page]);
 const loadSuppliers=async(q:string)=>{const result=await api<ProcurementPoOptions>("admin.procurement.purchases.options",{query:{supplierQ:q,variantQ:""}});return {options:result.suppliers.map(v=>({value:v.id,label:v.code+" · "+v.name})),more:result.moreSuppliers};};
 const loadVariants=async(q:string)=>{const result=await api<ProcurementPoOptions>("admin.procurement.purchases.options",{query:{supplierQ:"",variantQ:q}});return {options:result.variants.map(v=>({value:v.id,label:v.sku+" · "+v.productName+" / "+v.name+" ("+v.unit+")"})),more:result.moreVariants};};
 function begin(row?:ProcurementPoRow){
  setEditing(row??null);setFailure("");retry.current=null;
  setForm(row?{supplierId:row.supplierId,supplierLabel:row.supplierCode+" · "+row.supplierName,expectedOn:row.expectedOn??"",note:row.note,lines:row.lines.map(l=>({key:crypto.randomUUID(),variantId:l.variantId,label:l.sku+" · "+l.productName+" / "+l.variantName+" ("+l.unit+")",quantity:l.quantity,cost:(l.unitCostMinor/100).toFixed(2)}))}:blank());
  setOpen(true);
 }
 function changeLine(i:number,patch:Partial<Line>){setForm(f=>({...f,lines:f.lines.map((l,j)=>i===j?{...l,...patch}:l)}));}
 function beginAction(row:ProcurementPoRow,kind:Action){setFailure("");setReason("");setChannel("email");setTransmissionReference("");setSentAt("");setConfirmed(false);retry.current=null;setAction({row,kind});}
 async function send(op:string,body:Record<string,unknown>,id:string|undefined,expectedVersion:number,expectedStatus:ProcurementPoStatus){
  if(lock.current)return;
  const fingerprint=JSON.stringify({op,id,body});
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setFailure("");
  try{
   const result=await api<ProcurementPoOutcome>(op,{query:id?{id}:undefined,body,idempotencyKey:retry.current.key});
   if(!result.id||!result.reference||result.version!==expectedVersion||result.status!==expectedStatus||(id&&id!==result.id))throw new ApiError("BAD_RESPONSE","Purchase order outcome could not be verified. Retry the same information.");
   setOpen(false);setAction(null);retry.current=null;toast({title:"Purchase order "+result.status});await reload();
  }catch(e){setFailure(e instanceof ApiError?e.message:"Outcome could not be verified. Retry the same information or refresh.");}
  finally{lock.current=false;setBusy(false);}
 }
 function save(){
  const parsed=procurementPoCreateSchema.safeParse({supplierId:form.supplierId,expectedOn:form.expectedOn||null,note:form.note,lines:form.lines.map(l=>({variantId:l.variantId,quantity:l.quantity,unitCostMinor:minor(l.cost)}))});
  if(!parsed.success){setFailure("Choose an active supplier, distinct variants, positive quantities and valid cedi unit costs.");return;}
  void send(editing?"admin.procurement.purchases.update":"admin.procurement.purchases.create",editing?{...parsed.data,version:editing.version}:parsed.data,editing?.id,editing?editing.version+1:1,"draft");
 }
 function act(){
  if(!action)return;
  const parsed=procurementPoActionSchema.safeParse({version:action.row.version,action:action.kind,note:reason,...(action.kind==="record_sent"?{channel,reference:transmissionReference,sentAt:sentAt&&Number.isFinite(Date.parse(sentAt+"Z"))?new Date(sentAt+"Z").toISOString():"",confirmedSent:confirmed}:{})});
  if(!parsed.success){setFailure("Enter the required reason and, for transmission, channel, reference, actual UTC time and confirmation.");return;}
  const next:Record<Action,ProcurementPoStatus>={submit:"submitted",approve:"approved",reject:"rejected",cancel:"cancelled",record_sent:"approved"};
  void send("admin.procurement.purchases.action",parsed.data,action.row.id,action.row.version+1,next[action.kind]);
 }
 return <section className="space-y-4">
 <header className="flex flex-wrap justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Purchase orders</h1><p className="text-sm text-muted-foreground">Purchase orders and approval · {data?.locationName??"Configured Ghana branch"}</p></div><div className="flex gap-2"><Button asChild variant="outline"><Link href="/admin/inventory/receiving">Receipt history</Link></Button><Button variant="outline" onClick={reload} disabled={loading}>Refresh</Button><Button disabled={loading||!!error||!data} onClick={()=>begin()}><Plus className="size-4"/> New purchase order</Button></div></header>
 <p className="rounded-xl border bg-card p-3 text-sm">Approval authorizes the recorded internal order only. It does not send an order to the supplier, pay an invoice, receive goods or change stock. Receiving and supplier transmission require a separate verified workflow.</p>
 <div role="group" aria-label="Purchase order status" className="flex flex-wrap gap-2">{(["all",...procurementPoStatuses] as const).map(s=><Button key={s} variant={status===s?"default":"outline"} aria-pressed={status===s} onClick={()=>{setStatus(s);setPage(1)}} className="capitalize">{s}</Button>)}</div>
 <form className="flex gap-2 flex-wrap" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1)}}><Input type="search" aria-label="Search purchase orders" className="min-w-0 flex-1" maxLength={100} placeholder="Reference or supplier" value={search} onChange={e=>setSearch(e.target.value)}/><Button type="submit">Search</Button><Button variant="outline" type="button" onClick={()=>{setSearch("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={4} label="Loading purchase orders"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="space-y-3">{data.rows.map(row=><article key={row.id} className="rounded-xl border bg-card p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold break-all">{row.reference}</h2><p className="text-sm">{row.supplierCode} · {row.supplierName}</p><p className="text-xs text-muted-foreground capitalize">{row.status} · v{row.version} · expected {row.expectedOn?formatGhanaDate(row.expectedOn):"not set"}</p></div><strong className="tabular-nums">{formatMoney(row.totalMinor)}</strong></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/60"><tr><th className="p-2">Item</th><th className="p-2">Ordered</th><th className="p-2">Received / remaining</th><th className="p-2">Unit cost</th><th className="p-2">Line total</th></tr></thead><tbody>{row.lines.map(l=><tr key={l.variantId} className="border-t"><td className="p-2">{l.productName} · {l.variantName}<p className="text-xs text-muted-foreground">{l.sku}</p></td><td className="p-2">{l.quantity} {l.unit}</td><td className="p-2">{l.receivedQuantity} / {l.remainingQuantity} {l.unit}</td><td className="p-2">{formatMoney(l.unitCostMinor)}</td><td className="p-2">{formatMoney(l.lineTotalMinor)}</td></tr>)}</tbody></table></div>{row.status==="approved"&&<p className="text-sm">{row.transmission?"Supplier transmission recorded: "+row.transmission.channel.replaceAll("_"," ")+" · "+row.transmission.reference+" · "+formatGhanaDateTime(row.transmission.sentAt,true):"No supplier transmission recorded."}</p>}{row.status==="approved"&&<p className="text-sm capitalize">Receiving: {row.receivingStatus.replaceAll("_"," ")}</p>}{row.note&&<p className="text-sm break-words">{row.note}</p>}{row.submissionNote&&<p className="text-sm break-words">Submitted: {row.submissionNote}</p>}{row.decisionNote&&<p className="text-sm">Decision: {row.decisionNote}</p>}<div className="flex flex-wrap gap-2">{row.canEdit&&<Button size="sm" variant="outline" onClick={()=>begin(row)}>Edit order</Button>}{row.canSubmit&&<Button size="sm" onClick={()=>beginAction(row,"submit")}>Submit for approval</Button>}{row.canDecide&&<><Button size="sm" onClick={()=>beginAction(row,"approve")}>Approve</Button><Button size="sm" variant="outline" onClick={()=>beginAction(row,"reject")}>Reject</Button></>}{row.canReceive&&<Button size="sm" onClick={()=>setReceiving(row)}>Receive goods</Button>}{row.canRecordSent&&<Button size="sm" variant="outline" onClick={()=>beginAction(row,"record_sent")}>Record supplier transmission</Button>}{row.canCancel&&<Button size="sm" variant="outline" onClick={()=>beginAction(row,"cancel")}>Cancel order</Button>}</div></article>)}</div>:<EmptyState icon={Boxes} title="No matching purchase orders"/>}
 {data?.limitReached&&<p className="text-sm">Narrow the search to view additional orders.</p>}
 <nav aria-label="Purchase order pages" className="flex justify-between items-center"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 <Dialog open={open} onOpenChange={v=>{if(!lock.current)setOpen(v)}}><DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{editing?"Edit purchase order":"New purchase order"}</DialogTitle><DialogDescription>Enter the supplier, items, quantities and costs. Save the purchase order, then submit it for independent approval.</DialogDescription></DialogHeader>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();save()}}>
 <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5 min-w-0"><Label htmlFor="po-supplier">Supplier</Label><SearchableDropdown id="po-supplier" aria-label="Supplier" required disabled={busy} value={form.supplierId} selectedLabel={form.supplierLabel} loadOptions={loadSuppliers} placeholder="Search supplier by name or code" onValueChange={id=>setForm(f=>({...f,supplierId:id,supplierLabel:""}))}/></div><div><Label htmlFor="po-expected">Expected date (optional)</Label><DateField id="po-expected" type="date" value={form.expectedOn} disabled={busy} onValueChange={e=>setForm(f=>({...f,expectedOn:e}))}/></div></div>
 {form.lines.map((l,i)=><div key={l.key} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(90px,1fr)_minmax(105px,1fr)_36px]"><div><Label htmlFor={"po-variant-"+i}>Variant {i+1}</Label><SearchableDropdown id={"po-variant-"+i} aria-label={"Product variant "+(i+1)} required value={l.variantId} selectedLabel={l.label} disabled={busy} loadOptions={loadVariants} placeholder="Search SKU or product" onValueChange={id=>changeLine(i,{variantId:id,label:""})}/></div><div><Label htmlFor={"po-qty-"+i}>Quantity</Label><Input id={"po-qty-"+i} inputMode="decimal" required maxLength={12} disabled={busy} value={l.quantity} onChange={e=>changeLine(i,{quantity:e.target.value})}/></div><div><Label htmlFor={"po-cost-"+i}>Unit cost (₵)</Label><Input id={"po-cost-"+i} inputMode="decimal" required maxLength={10} disabled={busy} value={l.cost} onChange={e=>changeLine(i,{cost:e.target.value})}/></div><Button type="button" variant="outline" size="icon" className="h-9 w-9 justify-self-end sm:justify-self-auto" aria-label={"Remove line "+(i+1)} disabled={busy||form.lines.length===1} onClick={()=>setForm(f=>({...f,lines:f.lines.filter((_,j)=>i!==j)}))}><Trash2 className="size-4"/></Button></div>)}
 <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-3 text-sm"><span>Estimated purchase total</span><strong className="tabular-nums">{form.lines.every(l=>lineTotal(l)!==null)?formatMoney(form.lines.reduce((sum,l)=>sum+(lineTotal(l)??0),0)):"—"}</strong></div>
 <Button type="button" variant="outline" disabled={busy||form.lines.length>=50} onClick={()=>setForm(f=>({...f,lines:[...f.lines,blankLine()]}))}>Add line</Button>
 <div><Label htmlFor="po-note">Order note</Label><Textarea id="po-note" maxLength={1000} disabled={busy} value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))}/></div>
 {failure&&<p role="alert" className="text-destructive text-sm">{failure}</p>}
 <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Close</Button><Button type="submit" disabled={busy}>{busy?"Saving…":"Save purchase order"}</Button></DialogFooter></form></DialogContent></Dialog>
 <Dialog open={!!action} onOpenChange={v=>{if(!v&&!lock.current)setAction(null)}}><DialogContent><DialogHeader><DialogTitle className="capitalize">{action?.kind==="record_sent"?"Record supplier transmission":action?.kind+" purchase order"}</DialogTitle><DialogDescription>{action?.row.reference} · {action&&formatMoney(action.row.totalMinor)}. This does not transmit a supplier order or change stock.</DialogDescription></DialogHeader>{action?.kind==="record_sent"&&<div className="space-y-3"><p className="text-sm">Record a transmission already completed outside this application. Do not enter contact details, credentials or attachment contents. This is an administrator attestation, not delivery verification.</p><Label htmlFor="po-send-channel">Channel</Label><select id="po-send-channel" className="w-full rounded-md border bg-background p-2 text-sm" value={channel} disabled={busy} onChange={e=>setChannel(e.target.value as typeof channel)}>{procurementTransmissionChannels.map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select><Label htmlFor="po-send-reference">Non-sensitive external reference</Label><Input id="po-send-reference" value={transmissionReference} maxLength={120} disabled={busy} onChange={e=>setTransmissionReference(e.target.value)}/><Label htmlFor="po-sent-at">Actual sent time (UTC)</Label><DateField id="po-sent-at" type="datetime-local" step="1" value={sentAt} disabled={busy} onValueChange={e=>setSentAt(e)}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the approved order was actually sent to the supplier.</label></div>}<Label htmlFor="po-action-reason">Reason</Label><Textarea id="po-action-reason" value={reason} maxLength={500} disabled={busy} onChange={e=>setReason(e.target.value)}/>{failure&&<p role="alert" className="text-destructive text-sm">{failure}</p>}<DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setAction(null)}>Close</Button><Button disabled={busy||reason.trim().length<3||(action?.kind==="record_sent"&&(!confirmed||!sentAt||transmissionReference.trim().length<3))} onClick={act} className="capitalize">{busy?"Saving…":action?.kind==="record_sent"?"Record transmission":action?.kind}</Button></DialogFooter></DialogContent></Dialog>
 {receiving&&<MatchedReceiptDialog key={receiving.id+":"+receiving.version} order={receiving} onClose={()=>setReceiving(null)} onSaved={()=>{setReceiving(null);void reload();}}/>}
 </section>;
}

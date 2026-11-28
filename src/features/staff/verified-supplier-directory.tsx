"use client";
import {useRef,useState} from "react";
import {api,ApiError} from "@/services/client";
import type {ProcurementSupplierPage,ProcurementSupplierRow,ProcurementSupplierOutcome} from "@/services/contracts";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {useToast} from "@/hooks/use-toast";
import {Landmark,Plus,Pencil} from "lucide-react";
type Status="all"|"active"|"inactive";
type Form={code:string;name:string;phone:string;email:string;notes:string;isActive:boolean};
const empty:Form={code:"",name:"",phone:"",email:"",notes:"",isActive:true};
export function VerifiedSupplierDirectory(){
 const {toast}=useToast();
 const [status,setStatus]=useState<Status>("all"),[input,setInput]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const [editing,setEditing]=useState<ProcurementSupplierRow|null>(null),[open,setOpen]=useState(false),[form,setForm]=useState<Form>(empty),[busy,setBusy]=useState(false),[formError,setFormError]=useState("");
 const lock=useRef(false),retry=useRef<{fingerprint:string;key:string}|null>(null);
 const {data,loading,error,reload}=useApiData(async()=>{
   const value=await api<ProcurementSupplierPage>("admin.procurement.suppliers.list",{query:{status,q,page}});
   if(value.page!==page||value.q!==q||value.status!==status||!Array.isArray(value.rows))throw new ApiError("BAD_RESPONSE","Could not verify the supplier directory.");
   return value;
 },[status,q,page]);
 function begin(row?:ProcurementSupplierRow){
  retry.current=null;setFormError("");setEditing(row??null);
  setForm(row?{code:row.code,name:row.name,phone:row.phone,email:row.email??"",notes:row.notes,isActive:row.isActive}:empty);
  setOpen(true);
 }
 function field<K extends keyof Form>(key:K,value:Form[K]){setForm(f=>({...f,[key]:value}));}
 async function save(){
  if(lock.current)return;
  const fields={name:form.name.trim(),phone:form.phone.trim(),email:form.email.trim(),notes:form.notes.trim(),isActive:form.isActive};
  const body=editing?{...fields,version:editing.version}:{...fields,code:form.code.trim().toUpperCase()};
  const fingerprint=JSON.stringify({id:editing?.id,body});
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setFormError("");
  try{
   const result=await api<ProcurementSupplierOutcome>(editing?"admin.procurement.suppliers.update":"admin.procurement.suppliers.create",{body,query:editing?{id:editing.id}:undefined,idempotencyKey:retry.current.key});
   if(!result.id||result.version!==(editing?editing.version+1:1)||(editing&&result.id!==editing.id))throw new ApiError("BAD_RESPONSE","Supplier outcome could not be verified. Retry the same information.");
   setOpen(false);retry.current=null;toast({title:editing?"Supplier updated":"Supplier registered"});await reload();
  }catch(e){setFormError(e instanceof ApiError?e.message:"Supplier outcome could not be confirmed. Retry the same information or refresh the directory.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="space-y-4">
 <header className="flex flex-wrap justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Suppliers</h1><p className="text-sm text-muted-foreground">Production supplier master records · administrator access</p></div><div className="flex gap-2"><Button variant="outline" disabled={loading} onClick={reload}>Refresh</Button><Button disabled={loading||!!error||!data} onClick={()=>begin()}><Plus className="size-4"/> Register supplier</Button></div></header>
 <p className="rounded-xl border bg-card p-3 text-sm">Supplier codes are permanent. Deactivation preserves records. Purchase orders, receipt matching and supplier balances require separate verified workflows and are not displayed as zero.</p>
 <div role="group" aria-label="Supplier status" className="flex flex-wrap gap-2">{(["all","active","inactive"] as const).map(s=><Button key={s} variant={status===s?"default":"outline"} aria-pressed={status===s} onClick={()=>{setStatus(s);setPage(1)}}>{s==="all"?"All suppliers":s==="active"?"Active":"Inactive"}</Button>)}</div>
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(input.trim());setPage(1)}}><Input className="min-w-0 flex-1" type="search" aria-label="Search suppliers" placeholder="Supplier name or code" value={input} maxLength={100} onChange={e=>setInput(e.target.value)}/><Button type="submit">Search</Button><Button type="button" variant="outline" onClick={()=>{setInput("");setQ("");setPage(1)}}>Clear</Button></form>
 {loading?<LoadingState rows={4} label="Loading suppliers"/>:error?<ErrorState message={error} onRetry={reload}/>:data?.rows.length?<div className="grid gap-3 lg:grid-cols-2">{data.rows.map(row=><article key={row.id} className="rounded-xl border bg-card p-4 space-y-2"><header className="flex justify-between gap-2"><div><h2 className="font-semibold">{row.name}</h2><p className="text-xs text-muted-foreground font-mono">{row.code} · {row.isActive?"Active":"Inactive"}</p></div><Button variant="outline" size="sm" onClick={()=>begin(row)}><Pencil className="size-4"/> Edit</Button></header><p className="text-sm break-all">{row.phone}{row.email&&" · "+row.email}</p><p className="text-sm whitespace-pre-wrap break-words text-muted-foreground">{row.notes||"No notes"}</p></article>)}</div>:<EmptyState icon={Landmark} title="No matching supplier records"/>}
 {data?.limitReached&&<p className="text-sm">Narrow your search to see further records.</p>}
 <nav aria-label="Supplier pages" className="flex justify-between items-center"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 <Dialog open={open} onOpenChange={value=>{if(!lock.current)setOpen(value)}}><DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{editing?"Edit supplier":"Register supplier"}</DialogTitle><DialogDescription>Use business contact details only. Do not include payment credentials or identity documents in notes.</DialogDescription></DialogHeader>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}>
 <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="supplier-code">Supplier code</Label><Input id="supplier-code" required minLength={2} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,31}" disabled={busy||!!editing} value={form.code} onChange={e=>field("code",e.target.value)}/></div><div><Label htmlFor="supplier-name">Business name</Label><Input id="supplier-name" required minLength={2} maxLength={160} disabled={busy} value={form.name} onChange={e=>field("name",e.target.value)}/></div><div><Label htmlFor="supplier-phone">Business phone</Label><Input id="supplier-phone" required type="tel" minLength={7} maxLength={24} disabled={busy} value={form.phone} onChange={e=>field("phone",e.target.value)}/></div><div><Label htmlFor="supplier-email">Business email (optional)</Label><Input id="supplier-email" type="email" maxLength={254} disabled={busy} value={form.email} onChange={e=>field("email",e.target.value)}/></div></div>
 <div><Label htmlFor="supplier-notes">Notes</Label><Textarea id="supplier-notes" maxLength={1000} disabled={busy} value={form.notes} onChange={e=>field("notes",e.target.value)}/></div>
 <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={form.isActive} disabled={busy} onChange={e=>field("isActive",e.target.checked)}/> Active supplier</label>
 {formError&&<p role="alert" className="text-destructive text-sm">{formError}</p>}
 <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy?"Saving…":"Save supplier"}</Button></DialogFooter></form>
 </DialogContent></Dialog>
 </section>;
}

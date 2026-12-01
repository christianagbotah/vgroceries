"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {api,ApiError} from "@/services/client";
import {catalogueProductSetupSchema,type CatalogueProductSetupInput,type CatalogueProductSetupOutcome,type AdminProductDetail} from "@/services/contracts";
type Withdrawal=Extract<CatalogueProductSetupInput,{action:"withdraw"}>;
export function CatalogueWithdrawal({product,reload}:{product:AdminProductDetail;reload:()=>Promise<void>}){
 const [open,setOpen]=useState(false),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState("");
 const [refreshPending,setRefreshPending]=useState(false);
 const lock=useRef(false),retry=useRef<{key:string;body:Withdrawal}|null>(null);
 async function save(){
  if(lock.current)return;
  if(!retry.current){
   const p=catalogueProductSetupSchema.safeParse({action:"withdraw",expectedPublished:true,expectedProductName:product.name,expectedVariantIds:product.variants.map(v=>v.id),confirmedWithdrawal:confirmed,note});
   if(!p.success||p.data.action!=="withdraw"){setError("Confirm withdrawal and provide a reviewed reason.");return;}
   retry.current={key:crypto.randomUUID(),body:p.data};
  }
  lock.current=true;setBusy(true);setError("");
  try{
   const r=await api<CatalogueProductSetupOutcome>("admin.catalog.setup",{query:{id:product.id},body:retry.current.body,idempotencyKey:retry.current.key});
   if(r.productId!==product.id||r.published!==false||r.variantId!==undefined)throw new ApiError("BAD_RESPONSE","Withdrawal outcome could not be verified.");
   retry.current=null;setUncertain(false);setOpen(false);setRefreshPending(true);
   try{await reload();setRefreshPending(false);}catch{/* Confirmed write; never retry mutation to refresh. */}
  }catch(e){
   const definite=e instanceof ApiError&&["VALIDATION_FAILED","FORBIDDEN","UNAUTHENTICATED","NOT_FOUND","CONFLICT","IDEMPOTENCY_CONFLICT","FEATURE_DISABLED"].includes(e.code);
   if(definite){retry.current=null;setUncertain(false);setError(e.message+" Refresh the product before another request.");}
   else{setUncertain(true);setError("Outcome uncertain. Retry the unchanged request.");}
  }finally{lock.current=false;setBusy(false);}
 }
 if(refreshPending)return <div className="space-y-2" role="status"><p>Product withdrawn. Refresh failed.</p><Button type="button" variant="outline" disabled={busy} onClick={async()=>{if(lock.current)return;lock.current=true;setBusy(true);try{await reload();setRefreshPending(false);}catch{/* Remain read-only until refresh succeeds. */}finally{lock.current=false;setBusy(false);}}}>Refresh withdrawn product</Button></div>;
 return <><Button variant="outline" onClick={()=>{setNote("");setConfirmed(false);setError("");setOpen(true);}}>Withdraw from new sales</Button>
 <Dialog open={open} onOpenChange={v=>{if(!v&&!busy&&!uncertain)setOpen(false);}}><DialogContent showCloseButton={!busy&&!uncertain} className="max-h-[90vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Withdraw {product.name}?</DialogTitle><DialogDescription>Removes this product from new online and counter sales. Existing stock, variants and history are preserved. Unresolved orders or holds prevent withdrawal.</DialogDescription></DialogHeader>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><label className="block text-sm">Reviewed reason<Input required minLength={8} maxLength={500} value={note} disabled={busy||uncertain} onChange={e=>setNote(e.target.value)}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy||uncertain} onChange={e=>setConfirmed(e.target.checked)}/> I authorize removal from new sales, not deletion or adjustment of stock.</label>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy||uncertain} onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Withdraw product"}</Button></DialogFooter></form></DialogContent></Dialog></>;
}

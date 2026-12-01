"use client";
import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {apiOps,ApiError} from "@/services/client";
import type {ProductMediaView} from "@/services/contracts";
import {productMediaAltTextCorrectionSchema,type ProductMediaAltTextCorrection} from "../../../packages/contracts/src/product-media-alt-text";

export function MediaAltTextEditor({item,disabled,onSaved}:{item:ProductMediaView;disabled:boolean;onSaved:()=>Promise<void>}){
 const [open,setOpen]=useState(false),[expected,setExpected]=useState(""),[description,setDescription]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState("");
 const [refreshPending,setRefreshPending]=useState(false);
 const lock=useRef(false),retry=useRef<{key:string;body:ProductMediaAltTextCorrection}|null>(null);
 function begin(){setExpected(item.altText);setDescription(item.altText);setNote("");setConfirmed(false);setError("");setOpen(true);}
 async function save(){
  if(lock.current)return;
  if(!retry.current){
   const p=productMediaAltTextCorrectionSchema.safeParse({expectedAltText:expected,altText:description,note,confirmedAccurate:confirmed});
   if(!p.success||p.data.altText===expected){setError("Enter a changed accurate description and review note, then confirm.");return;}
   retry.current={key:crypto.randomUUID(),body:p.data};
  }
  lock.current=true;setBusy(true);setError("");
  try{
   await apiOps.productMediaCorrectAltText(item.id,item.productId,retry.current.body,retry.current.key);
   retry.current=null;setUncertain(false);setOpen(false);setRefreshPending(true);
   try{await onSaved();setRefreshPending(false);}catch{/* Confirmed write; never retry mutation to refresh. */}
  }catch(e){
   const definite=e instanceof ApiError&&["VALIDATION_FAILED","FORBIDDEN","UNAUTHENTICATED","MEDIA_NOT_FOUND","NOT_FOUND","CONFLICT","IDEMPOTENCY_CONFLICT"].includes(e.code);
   if(definite){retry.current=null;setUncertain(false);setError(e.message+" Refresh the media workspace before another edit.");}
   else{setUncertain(true);setError("The outcome could not be verified. Retry the unchanged request.");}
  }finally{lock.current=false;setBusy(false);}
 }
 if(refreshPending)return <div className="space-y-2" role="status"><p>Description saved. Refresh failed.</p><Button type="button" variant="outline" disabled={busy} onClick={async()=>{if(lock.current)return;lock.current=true;setBusy(true);try{await onSaved();setRefreshPending(false);}catch{/* Remain read-only until refresh succeeds. */}finally{lock.current=false;setBusy(false);}}}>Refresh saved description</Button></div>;
 if(!open)return <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={begin}>Correct alt text</Button>;
 return <form className="space-y-2 rounded border p-2" onSubmit={e=>{e.preventDefault();void save()}}>
  <p className="text-xs">Describe the visible product accurately. Do not add unverified nutrition, brand or health claims. Approval and image bytes are unchanged.</p>
  <label className="block text-xs">Image description<Textarea aria-label="Corrected image description" value={description} required maxLength={1000} disabled={busy||uncertain||disabled} onChange={e=>setDescription(e.target.value)}/></label>
  <label className="block text-xs">Review note<Input aria-label="Alt text review note" value={note} required minLength={8} maxLength={500} disabled={busy||uncertain||disabled} onChange={e=>setNote(e.target.value)}/></label>
  <label className="flex gap-2 text-xs"><input type="checkbox" checked={confirmed} disabled={busy||uncertain||disabled} onChange={e=>setConfirmed(e.target.checked)}/> I verified this description against the image.</label>
  {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}
  <div className="flex flex-wrap gap-2"><Button type="submit" size="sm" disabled={busy||disabled||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Save description"}</Button><Button type="button" variant="outline" size="sm" disabled={busy||uncertain} onClick={()=>setOpen(false)}>Cancel</Button></div>
 </form>;
}

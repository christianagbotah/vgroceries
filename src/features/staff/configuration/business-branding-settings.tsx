"use client";
import {useEffect,useState} from "react";
import Image from "next/image";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {useToast} from "@/hooks/use-toast";
import {configurationApi} from "./client";
import type {BusinessBrandingView} from "@/services/contracts";

export function BusinessBrandingSettings(){
 const {toast}=useToast();
 const router=useRouter();
 const [view,setView]=useState<BusinessBrandingView|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 const [inputKey,setInputKey]=useState(0);
 useEffect(()=>{let active=true;configurationApi.branding().then(v=>{if(active){setView(v);setError("");}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load logo.");});return()=>{active=false;};},[revision]);
 async function change(remove:boolean){
  if(!view||busy||(!remove&&!file))return;
  setBusy(true);setError("");
  try{
   const result=remove?await configurationApi.removeLogo(view.version):await configurationApi.uploadLogo(file!,view.version);
   setView(result);setFile(null);setInputKey(k=>k+1);router.refresh();
   toast({title:remove?"Custom logo removed":"Company logo saved",description:"The storefront uses the saved logo on its next page load."});
  }catch(e){setError(e instanceof Error?e.message:"Branding could not be saved.");}
  finally{setBusy(false);}
 }
 return <section className="space-y-4 rounded-xl border bg-card p-5" aria-labelledby="branding-title">
  <div><h2 id="branding-title" className="text-lg font-semibold">Company logo</h2><p className="text-sm text-muted-foreground">Upload your own company logo for the storefront, staff sign-in, administration and browser icon. Use a PNG, JPEG or WebP file (up to 2 MiB). Your company logo is stored in this installation's database.</p></div>
  {view?.logoDataUrl?<div className="flex min-h-20 items-center rounded-lg border bg-white p-3"><Image src={view.logoDataUrl} width={240} height={96} unoptimized alt="Saved company logo" className="h-16 w-auto max-w-full object-contain"/></div>:<p className="text-sm text-muted-foreground">No custom logo uploaded. The storefront uses its existing wordmark or business name.</p>}
  {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
  <div className="space-y-2"><Label htmlFor="company-logo-file">Select logo</Label><Input key={inputKey} id="company-logo-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={!view||busy} onChange={e=>{
   const candidate=e.target.files?.[0]??null;
   if(candidate&&candidate.size>2*1024*1024){setError("Choose a logo no larger than 2 MiB.");setFile(null);e.target.value="";return;}
   setError("");setFile(candidate);
  }}/></div>
  <div className="flex flex-wrap gap-2"><Button type="button" disabled={!view||!file||busy} onClick={()=>void change(false)}>{busy?"Saving…":"Upload and save logo"}</Button>
  <Button type="button" variant="outline" disabled={!view?.logoDataUrl||busy} onClick={()=>void change(true)}>Remove custom logo</Button>
  <Button type="button" variant="ghost" disabled={busy} onClick={()=>{setFile(null);setInputKey(k=>k+1);setRevision(v=>v+1);}}>Reload</Button></div>
 </section>;
}

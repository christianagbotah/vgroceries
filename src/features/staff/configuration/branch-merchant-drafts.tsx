"use client";
import {useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {branchMerchantDraftSchema,branchProviderLabels,type BranchMarketDraftView,type BranchMerchantStatusResponse,type BranchMerchantStatus} from "@/services/contracts";
import {configurationApi} from "./client";
const fields:Record<string,{key:string;label:string;secret:boolean}[]>={
 hubtel:[{key:"clientId",label:"Client ID",secret:true},{key:"clientSecret",label:"Client secret",secret:true},{key:"merchantAccountNumber",label:"Merchant account number",secret:false}],
 paystack:[{key:"secretKey",label:"Secret key",secret:true}],
 flutterwave:[{key:"secretKey",label:"Secret key",secret:true},{key:"webhookSecret",label:"Webhook signing secret",secret:true}],
};
export function BranchMerchantDrafts({branch}:{branch:BranchMarketDraftView}){
 const [data,setData]=useState<BranchMerchantStatusResponse|null>(null);
 const [selected,setSelected]=useState<BranchMerchantStatus|null>(null);
 const [values,setValues]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [reload,setReload]=useState(0);
 useEffect(()=>{let active=true;configurationApi.branchMerchants(branch.id).then(v=>{if(active){setData(v);setError("");}}).catch(()=>{if(active)setError("Unable to load merchant configuration.");});return()=>{active=false;};},[branch.id,branch.version,reload]);
 function close(){setSelected(null);setValues({});}
 async function save(e:React.FormEvent){
  e.preventDefault();if(!selected||busy||!data?.vaultReady||data.branchVersion!==branch.version)return;
  const parsed=branchMerchantDraftSchema.safeParse({provider:selected.provider,version:selected.draft?.version??0,branchVersion:branch.version,credentials:values});
  if(!parsed.success){setError("Enter all required merchant credentials in the expected format.");return;}
  setBusy(true);setError("");setNotice("");
  try{await configurationApi.saveBranchMerchant(branch.id,parsed.data);close();setNotice("Encrypted merchant draft saved. No payments activated.");setReload(v=>v+1);}
  catch{close();setError("Merchant draft could not be saved. Reload and re-enter the credentials.");setReload(v=>v+1);}
  finally{setBusy(false);}
 }
 return <div className="space-y-3 rounded-lg border bg-background p-4">
  <div><h3 className="font-semibold">Merchant accounts · {branch.name}</h3><p className="text-xs text-muted-foreground">{branch.currency} · Credentials are write-only, tied to this branch revision, and never used by live payment routing.</p></div>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {notice&&<p role="status" className="text-sm text-primary">{notice}</p>}
  {!data?<Button type="button" variant="outline" onClick={()=>setReload(v=>v+1)}>Reload merchant status</Button>:<>
    {!data.vaultReady&&<p className="text-sm text-muted-foreground">Credential vault not provisioned. Saving disabled.</p>}
    {data.branchVersion!==branch.version&&<p role="alert" className="text-sm text-destructive">Branch revision changed. Reload branch settings before saving.</p>}
    {data.providers.length===0&&<p className="text-sm text-muted-foreground">Choose a provider and save the branch first.</p>}
    {data.providers.map(p=><div key={p.provider} className="flex flex-wrap justify-between items-center gap-2 border rounded-md p-3"><div><p className="font-medium text-sm">{branchProviderLabels[p.provider as keyof typeof branchProviderLabels]??p.provider}</p><p className="text-xs text-muted-foreground">{!p.credentialsSupported?"Credential format awaiting integration":p.current?"Encrypted draft saved · unverified":p.draft?"Stale branch revision · replace required":"No merchant draft"}</p></div><Button size="sm" type="button" variant="outline" disabled={busy||!data.vaultReady||!p.credentialsSupported||data.branchVersion!==branch.version} onClick={()=>{setSelected(p);setValues({});setError("");setNotice("");}}>Enter credentials</Button></div>)}
    {selected&&<form className="space-y-3 border-t pt-3" autoComplete="off" onSubmit={save}>
      <p className="font-medium text-sm">{branchProviderLabels[selected.provider as keyof typeof branchProviderLabels]} merchant credentials</p>
      {(fields[selected.provider]??[]).map(f=><div key={f.key} className="space-y-1"><Label htmlFor={"branch-merchant-"+f.key}>{f.label}</Label><Input id={"branch-merchant-"+f.key} type={f.secret?"password":"text"} autoComplete="off" spellCheck={false} required disabled={busy} value={values[f.key]??""} onChange={e=>setValues({...values,[f.key]:e.target.value})}/></div>)}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy||!data.vaultReady}>{busy?"Saving…":"Save encrypted draft"}</Button><Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button></div>
    </form>}
  </>}
 </div>;
}

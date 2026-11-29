"use client";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import {useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {configurationApi} from "./client";
import {BranchMerchantDrafts} from "./branch-merchant-drafts";
import {branchMarkets,branchProviderLabels,branchMarketDraftCreateSchema,marketProviderCoverage,type BranchMarketDraftInput,type BranchMarketDraftView} from "@/services/contracts";

const empty:BranchMarketDraftInput={code:"",name:"",kind:"branch",country:"GH",primaryProvider:null,fallbackProvider:null};
const selectClass="h-11 w-full rounded-md border border-input bg-background px-3 text-sm";
function toInput(row:BranchMarketDraftView):BranchMarketDraftInput {
  return {code:row.code,name:row.name,kind:row.kind,country:row.country,primaryProvider:row.primaryProvider,fallbackProvider:row.fallbackProvider};
}
export function BranchMarketDrafts(){
  const [rows,setRows]=useState<BranchMarketDraftView[]|null>(null);
  const [form,setForm]=useState<BranchMarketDraftInput>(empty);
  const [editing,setEditing]=useState<BranchMarketDraftView|null>(null);
  const [merchantBranch,setMerchantBranch]=useState<BranchMarketDraftView|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [reload,setReload]=useState(0);
  useEffect(()=>{let active=true;configurationApi.branchMarkets().then(list=>{if(active){setRows(list);setError("");}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to load branch drafts.");});return()=>{active=false;};},[reload]);
  const market=branchMarkets[form.country];
  const providers=(Object.keys(branchProviderLabels) as (keyof typeof branchProviderLabels)[]).filter(p=>marketProviderCoverage(form.country,market.currency,p)!=="unsupported");
  function reset(){setEditing(null);setForm(empty);setError("");setNotice("");}
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy||!rows)return;
    const parsed=branchMarketDraftCreateSchema.safeParse(form);
    if(!parsed.success){setError(parsed.error.issues[0]?.message??"Check the branch details.");return;}
    setBusy(true);setError("");setNotice("");
    try{
      const saved=editing?await configurationApi.updateBranchMarket(editing.id,{...parsed.data,version:editing.version}):await configurationApi.createBranchMarket(parsed.data);
      setRows(prev=>[...(prev??[]).filter(row=>row.id!==saved.id),saved].sort((a,b)=>a.name.localeCompare(b.name)));
      setEditing(null);setForm(empty);setMerchantBranch(null);setNotice("Branch draft saved. Storefront and payments remain inactive.");
    }catch(e){setError(e instanceof Error?e.message:"Unable to save branch draft.");}finally{setBusy(false);}
  }
  const providerOption=(p:keyof typeof branchProviderLabels)=> <option key={p} value={p}>{branchProviderLabels[p]}{marketProviderCoverage(form.country,market.currency,p)==="requires_country_confirmation"?" (country confirmation required)":""}</option>;
  return <section className="space-y-5 rounded-xl border bg-card p-5">
    <div><h2 className="text-lg font-semibold">Head office &amp; branch markets</h2><p className="mt-1 text-sm text-muted-foreground">Prepare country-specific branches and payment choices. These are saved onboarding drafts, not active stores. Existing Ghana checkout and merchant settings are unchanged.</p></div>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice&&<p role="status" className="text-sm text-primary">{notice}</p>}
    {!rows?<Button variant="outline" onClick={()=>setReload(v=>v+1)} disabled={busy}>Reload branch drafts</Button>:<>
      <div className="space-y-2">
        {rows.length===0&&<p className="text-sm text-muted-foreground">No branch market drafts yet.</p>}
        {rows.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div className="min-w-0"><p className="font-semibold break-words">{row.name} · {row.code}</p><p className="text-sm text-muted-foreground">{row.kind==="head_office"?"Head office":"Branch"} · {branchMarkets[row.country].name} · {row.currency} · Draft only</p><p className="text-xs text-muted-foreground">{row.primaryProvider?branchProviderLabels[row.primaryProvider]:"No provider selected"}{row.fallbackProvider?" / "+branchProviderLabels[row.fallbackProvider]:""}</p></div><Button size="sm" variant="outline" disabled={busy} onClick={()=>{setEditing(row);setForm(toInput(row));setError("");setNotice("");}}>Edit draft</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>setMerchantBranch(row)}>Merchant accounts</Button></div>)}
      </div>
      {merchantBranch&&<BranchMerchantDrafts key={merchantBranch.id+":"+merchantBranch.version} branch={merchantBranch}/>}
      <form className="space-y-4 border-t pt-4" onSubmit={save}>
        <h3 className="font-semibold">{editing?"Edit branch draft":"Create branch draft"}</h3>
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="bm-code">Branch code</Label><Input id="bm-code" required maxLength={24} placeholder="ACC-HQ" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></div>
          <div className="space-y-1.5"><Label htmlFor="bm-name">Name</Label><Input id="bm-name" required maxLength={160} placeholder="Main branch" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></div>
          <div className="space-y-1.5"><Label htmlFor="bm-kind">Office type</Label><select id="bm-kind" className={selectClass} value={form.kind} onChange={e=>setForm({...form,kind:e.target.value as BranchMarketDraftInput["kind"]})}><option value="head_office">Head office</option><option value="branch">Branch</option></select></div>
          <div className="space-y-1.5"><Label htmlFor="bm-country">Country</Label><select id="bm-country" className={selectClass} value={form.country} onChange={e=>setForm({...form,country:e.target.value as BranchMarketDraftInput["country"],primaryProvider:null,fallbackProvider:null})}>{Object.entries(branchMarkets).map(([id,m])=><option key={id} value={id}>{m.name}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="bm-currency">Local currency</Label><Input id="bm-currency" readOnly value={market.symbol+" ("+market.currency+")"}/></div>
          <div className="space-y-1.5"><Label htmlFor="bm-timezone">Timezone</Label><Input id="bm-timezone" readOnly value={market.timezone}/></div>
          <div className="space-y-1.5"><Label htmlFor="bm-phone">Local customer phone example</Label><Input id="bm-phone" readOnly value={market.phoneExample}/><p className="text-xs text-muted-foreground">Country code {market.callingCode} handled internally after market activation.</p></div>
          <div className="space-y-1.5"><Label htmlFor="bm-primary">Preferred payment provider</Label><SearchableDropdown id="bm-primary" className={selectClass} value={form.primaryProvider??""} onValueChange={e=>{const provider=(e||null) as BranchMarketDraftInput["primaryProvider"];setForm({...form,primaryProvider:provider,fallbackProvider:!provider||provider===form.fallbackProvider?null:form.fallbackProvider});}}><option value="">Not selected</option>{providers.map(providerOption)}</SearchableDropdown></div>
          <div className="space-y-1.5"><Label htmlFor="bm-fallback">Fallback provider</Label><SearchableDropdown id="bm-fallback" className={selectClass} disabled={!form.primaryProvider||busy} value={form.fallbackProvider??""} onValueChange={e=>setForm({...form,fallbackProvider:(e||null) as BranchMarketDraftInput["fallbackProvider"]})}><option value="">None</option>{providers.filter(p=>p!==form.primaryProvider).map(providerOption)}</SearchableDropdown></div>
        </fieldset>
        <p className="text-sm text-muted-foreground">Provider selection does not verify merchant credentials, settlement or authorize payments. Activation is not available in this phase.</p>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy?"Saving…":"Save branch draft"}</Button>{editing&&<Button variant="outline" type="button" onClick={reset} disabled={busy}>Cancel edit</Button>}</div>
      </form>
    </>}
  </section>;
}

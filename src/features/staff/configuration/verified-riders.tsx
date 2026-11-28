"use client";
import {useRef,useState} from "react";
import {Bike,Users,RefreshCw,Truck,CheckCircle2,Clock} from "lucide-react";
import {api} from "@/services/client";
import {dispatchRiderFleetResponseSchema,riderAvailabilityRequestSchema,type DispatchRiderFleetResponse} from "@/services/contracts";
import {requireRealAdminTransport} from "./client";
import {useApiData} from "@/features/staff/admin-data";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {LoadingState,ErrorState} from "@/components/shared/states";
import {useAppDialog} from "@/components/shared/app-dialog";
import {useToast} from "@/hooks/use-toast";
import Link from "next/link";
import {z} from "zod";

type Rider=DispatchRiderFleetResponse["riders"][number];
const responseSchema=z.object({riderProfileId:z.string(),availability:z.enum(["available","offline"])}).strict();
const human=(s:string)=>s.replaceAll("_"," ");
export function VerifiedRiders(){
 const {data,loading,error,reload}=useApiData(async()=>{
  requireRealAdminTransport();
  return dispatchRiderFleetResponseSchema.parse(await api<unknown>("admin.verified.dispatch.fleet"));
 },[]);
 const [search,setSearch]=useState("");
 const [busy,setBusy]=useState<string|null>(null);
 const lock=useRef(false);
 const intents=useRef(new Map<string,{desired:string;key:string}>());
 const {toast}=useToast();
 const {askConfirmation,dialog}=useAppDialog(String(loading)+":"+String(error));
 async function toggle(row:Rider){
  if(lock.current||row.effectiveAvailability==="busy")return;
  lock.current=true;
  const desired=row.declaredAvailability==="available"?"offline":"available";
  try{
   if(!await askConfirmation({title:desired==="available"?"Mark rider available?":"Mark rider off duty?",description:row.name+" will be "+(desired==="available"?"eligible for dispatch if their account is active and they have no current job.":"unavailable for new assignments.")+" This does not change a delivery or payment record.",confirmLabel:desired==="available"?"Mark available":"Mark off duty",tone:"info"}))return;
   setBusy(row.riderProfileId);
   requireRealAdminTransport();
   const body=riderAvailabilityRequestSchema.parse({availability:desired});
   let intent=intents.current.get(row.riderProfileId);
   if(!intent||intent.desired!==desired){intent={desired,key:crypto.randomUUID()};intents.current.set(row.riderProfileId,intent);}
   const result=responseSchema.parse(await api<unknown>("admin.verified.riders.availability",{query:{riderProfileId:row.riderProfileId},body,idempotencyKey:intent.key}));
   if(result.riderProfileId!==row.riderProfileId||result.availability!==desired)throw Error("The server response did not match the requested update. Refresh to verify.");
   intents.current.delete(row.riderProfileId);
   await reload();toast({title:"Rider availability updated"});
  }catch(e){toast({title:"Availability could not be updated",description:e instanceof Error?e.message:"Refresh the directory before retrying.",variant:"destructive"});}
  finally{lock.current=false;setBusy(null);}
 }
 const rows=data?.riders??[];
 const filtered=rows.filter(r=>[r.name,r.phone,r.vehicle,human(r.kind)].some(v=>v.toLowerCase().includes(search.trim().toLowerCase())));
 return <main className="space-y-5 pb-10">{dialog}
  <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Riders</h1><p className="text-sm text-muted-foreground">Live rider directory, dispatch availability and delivery activity.</p></div><div className="flex flex-wrap gap-2"><Button asChild><Link href="/admin/recruitment/direct">Add rider</Link></Button><Button asChild variant="outline"><Link href="/admin/recruitment">Recruit riders</Link></Button><Button variant="outline" disabled={loading||!!busy} onClick={()=>void reload()}><RefreshCw className="size-4"/> Refresh</Button><Button asChild variant="outline"><Link href="/admin/dispatch">Dispatch</Link></Button></div></header>
  {loading?<LoadingState label="Loading registered riders"/>:error?<ErrorState message={error} onRetry={reload}/>:data?<>
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[{label:"Registered",count:rows.length,icon:Users},{label:"Available",count:rows.filter(r=>r.effectiveAvailability==="available").length,icon:CheckCircle2},{label:"On a job",count:rows.filter(r=>r.effectiveAvailability==="busy").length,icon:Truck},{label:"Off duty / inactive",count:rows.filter(r=>r.effectiveAvailability==="offline").length,icon:Clock}].map(item=><div key={item.label} className="rounded-xl border bg-card p-4"><item.icon className="size-5 text-primary"/><p className="mt-2 text-2xl font-semibold tabular-nums">{item.count}</p><p className="text-xs text-muted-foreground">{item.label}</p></div>)}</div>
   <Input aria-label="Search riders" placeholder="Search name, phone or vehicle" value={search} onChange={e=>setSearch(e.target.value)} className="max-w-md h-11"/>
   {!rows.length?<section className="rounded-xl border border-dashed p-8 text-center"><Bike className="mx-auto mb-3 size-9 text-muted-foreground"/><h2 className="font-semibold">No registered riders yet</h2><p className="mt-2 text-sm text-muted-foreground">No rider profiles have been registered in the live directory. Publish a rider vacancy, review applications and convert approved candidates through Recruitment.</p><Button asChild className="mt-4"><Link href="/admin/recruitment">Open recruitment</Link></Button></section>:!filtered.length?<p className="rounded-xl border p-6 text-sm">No riders match your search.</p>:["in_house","contracted"].map(kind=>{
    const group=filtered.filter(r=>r.kind===kind);
    if(!group.length)return null;
    return <section className="rounded-xl border bg-card overflow-hidden" key={kind}><h2 className="border-b p-4 font-semibold capitalize">{human(kind)} riders ({group.length})</h2><div className="table-scroll"><table className="w-full text-sm"><thead className="bg-muted/60 text-left"><tr>{["Rider","Vehicle","Availability","Completed jobs","Action"].map(label=><th scope="col" className="p-3 font-semibold" key={label}>{label}</th>)}</tr></thead><tbody>{group.map(r=><tr key={r.riderProfileId} className="border-t"><td className="p-3"><p className="font-medium">{r.name}</p><p className="text-xs text-muted-foreground">{r.phone||"No phone recorded"}</p></td><td className="p-3 capitalize">{human(r.vehicle)}</td><td className="p-3"><span className="rounded-md bg-muted px-2 py-1 font-medium">{r.effectiveAvailability==="busy"?"On a job":r.effectiveAvailability==="available"?"Available":"Off duty / inactive"}</span></td><td className="p-3 tabular-nums">{r.completedJobs}</td><td className="p-3"><Button variant="outline" size="sm" disabled={!!busy||r.effectiveAvailability==="busy"} onClick={()=>void toggle(r)}>{busy===r.riderProfileId?"Saving…":r.effectiveAvailability==="busy"?"On a job":r.declaredAvailability==="available"?"Mark off duty":"Mark available"}</Button></td></tr>)}</tbody></table></div></section>;
   })}
   <p className="text-xs text-muted-foreground">Live location and cash remittance totals are not supplied by this directory. Delivery assignments are managed in Dispatch.</p>
  </>:null}
 </main>;
}

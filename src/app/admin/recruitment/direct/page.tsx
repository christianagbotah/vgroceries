"use client";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import {formatGhanaDateTime} from "@/lib/ghana-date";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {api} from "@/services/client";
import {requireRealAdminTransport} from "@/features/staff/configuration/client";
import {directStaffHireSchema} from "@/services/contracts";
import {useAppDialog} from "@/components/shared/app-dialog";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
export default function DirectRegistration(){
 const [locations,setLocations]=useState<{id:string;name:string}[]|null>(null);
 const [role,setRole]=useState("rider"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [invitation,setInvitation]=useState<{code:string;expiresAt:string;role:string}|null>(null);
 const pending=useRef(false);
 const {askConfirmation,dialog}=useAppDialog(role);
 useEffect(()=>{let active=true;try{requireRealAdminTransport();api<{locations:{id:string;name:string}[]}>("admin.recruitment.list").then(d=>{if(active)setLocations(d.locations)}).catch(()=>{if(active)setError("Could not load active branches. Refresh to retry.")});}catch(e){setError(e instanceof Error?e.message:"Registration unavailable.");}return()=>{active=false};},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(pending.current||invitation)return;
  const data=new FormData(e.currentTarget);
  const parsed=directStaffHireSchema.safeParse({name:data.get("name"),email:data.get("email"),phone:data.get("phone"),role,locationId:data.get("locationId"),identityVerified:data.get("identityVerified")==="on",reviewNote:data.get("reviewNote"),...(role==="rider"?{riderKind:data.get("riderKind"),vehicle:data.get("vehicle")}:{})});
  if(!parsed.success){setError(parsed.error.issues[0]?.message??"Check registration details.");return;}
  pending.current=true;setBusy(true);setError("");
  try{
   if(!await askConfirmation({title:"Create approved staff invitation?",description:"Register "+parsed.data.name+" as "+role.replaceAll("_"," ")+". The account remains inactive until the staff member redeems the invitation. No public application will be created.",confirmLabel:"Create invitation"}))return;
   requireRealAdminTransport();
   const result=await api<{code:string;expiresAt:string;role:string}>("admin.recruitment.direct-hire",{body:parsed.data});
   setInvitation(result);
  }catch(e){setError(e instanceof Error?e.message:"Registration failed. Check the staff directory before retrying.");}
  finally{pending.current=false;setBusy(false);}
 }
 return <section className="max-w-3xl space-y-5">{dialog}<header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Register staff directly</h1><p className="text-sm text-muted-foreground">For candidates already interviewed and approved outside the online Careers workflow.</p></div><Button asChild variant="outline"><Link href="/admin/recruitment">Recruitment</Link></Button></header>
 {error&&<p role="alert" className="rounded-lg border p-3 text-destructive">{error}</p>}
 {invitation?<section role="status" className="space-y-3 rounded-xl border bg-card p-5"><h2 className="font-semibold">Registration saved — activation pending</h2><p>Share the one-time code privately with the verified recipient. It expires {formatGhanaDateTime(invitation.expiresAt)} GMT.</p><p className="break-all rounded-md bg-muted p-3 font-mono text-sm">{invitation.code}</p><p>Activation page: <Link className="underline" href="/staff/activate">/staff/activate</Link></p><div className="flex flex-wrap gap-2"><Button onClick={()=>setInvitation(null)}>Register another</Button><Button asChild variant="outline"><Link href={invitation.role==="rider"?"/admin/riders":"/admin/team"}>View directory</Link></Button></div></section>:<form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-5"><fieldset disabled={busy||!locations} className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><label>Full name<Input name="name" required maxLength={120}/></label><label>Email<Input name="email" type="email" required maxLength={254}/></label><label>Mobile number<Input name="phone" type="tel" placeholder="024 123 4567" required maxLength={20}/></label><label>Role<select className="block w-full rounded-md border bg-background p-2" value={role} onChange={e=>setRole(e.target.value)}><option value="rider">Rider</option><option value="cashier">Cashier</option><option value="inventory_manager">Inventory manager</option></select></label><label>Branch<SearchableDropdown name="locationId" required className="block w-full rounded-md border bg-background p-2"><option value="">Select active branch</option>{locations?.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</SearchableDropdown></label>{role==="rider"&&<><label>Rider category<select name="riderKind" className="block w-full rounded-md border bg-background p-2"><option value="in_house">In-house</option><option value="contracted">Contracted</option></select></label><label>Vehicle type<select name="vehicle" className="block w-full rounded-md border bg-background p-2"><option value="motorcycle">Motorcycle</option><option value="bicycle">Bicycle</option><option value="car">Car</option></select></label></>}</div><label className="block">Hiring review note<Textarea name="reviewNote" required minLength={10} maxLength={1000} placeholder="Record the hiring decision without identity numbers or sensitive documents."/></label><label className="flex items-start gap-2 text-sm"><input name="identityVerified" type="checkbox" required/>I confirm that the candidate's identity and hiring decision have been reviewed.</label><Button type="submit" disabled={busy||!locations?.length}>{busy?"Saving…":"Register and create invitation"}</Button></fieldset></form>}
 </section>;
}

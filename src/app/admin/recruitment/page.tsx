"use client";
import {useEffect,useState} from "react";
import {api} from "@/services/client";
import {requireRealAdminTransport} from "@/features/staff/configuration/client";
import {useAppDialog} from "@/components/shared/app-dialog";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {recruitmentTransitions,type VacancyInput} from "@/services/contracts";
type Vacancy=VacancyInput&{id:string;version:number;locationName:string;_count:{applications:number}};
type Candidate={id:string;name:string;email:string;phone:string;locality:string;experience:string;status:string;version:number;reviewNote:string;interviewAt:string|null};
type Directory={vacancies:Vacancy[];locations:{id:string;name:string}[]};
const initial={title:"",role:"rider",locationId:"",description:"",requirements:"",employmentType:"full_time",closingAt:"",status:"draft"} as VacancyInput;
const label=(s:string)=>s.replaceAll("_"," ");
export default function RecruitmentPage(){
 const [directory,setDirectory]=useState<Directory|null>(null),[edit,setEdit]=useState<Vacancy|null>(null),[form,setForm]=useState<VacancyInput>(initial),[show,setShow]=useState(false),[selected,setSelected]=useState<Vacancy|null>(null),[rows,setRows]=useState<Candidate[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[code,setCode]=useState<{code:string;expiresAt:string}|null>(null);
 const {askConfirmation,requestText,dialog}=useAppDialog(selected?.id??"");
 async function load(){requireRealAdminTransport();setDirectory(await api<Directory>("admin.recruitment.list"));}
 async function loadApplications(v:Vacancy){requireRealAdminTransport();const data=await api<{applications:Candidate[];capped:boolean}>("admin.recruitment.applications",{query:{id:v.id}});setRows(data.applications);if(data.capped)setError("Showing the latest 500 applications; pagination is required for older records.");}
 useEffect(()=>{let active=true;try{requireRealAdminTransport();api<Directory>("admin.recruitment.list").then(d=>{if(active)setDirectory(d)}).catch(e=>{if(active)setError(e.message)});}catch(e){setError(e instanceof Error?e.message:"Recruitment unavailable.");}return()=>{active=false};},[]);
 async function run(action:()=>Promise<void>){if(busy)return;setBusy(true);setError("");try{requireRealAdminTransport();await action();}catch(e){setError(e instanceof Error?e.message:"Operation failed.");}finally{setBusy(false);}}
 const update=(key:keyof VacancyInput,value:string)=>setForm(f=>({...f,[key]:value}));
 function start(v:Vacancy|null){setEdit(v);setForm(v?{title:v.title,role:v.role,locationId:v.locationId,description:v.description,requirements:v.requirements,employmentType:v.employmentType,closingAt:v.closingAt.slice(0,16),status:v.status}:initial);setShow(true);}
 async function review(row:Candidate,status:string){
  const note=await requestText({title:label(status)+" applicant",description:"Record the administrative review decision.",fieldLabel:"Review note",required:true,maxLength:1000});if(note===null)return;
  let interviewAt:string|null=null;
  if(status==="interview"){const value=await requestText({title:"Schedule interview",description:"Enter date and time in Ghana time (UTC), e.g. 2026-12-04T10:00.",fieldLabel:"Interview date and time",required:true,maxLength:32});if(value===null)return;const date=new Date(value+"Z");if(!Number.isFinite(date.getTime())){setError("Enter a valid interview date and time.");return;}interviewAt=date.toISOString();}
  await run(async()=>{await api("admin.recruitment.review",{query:{id:row.id},body:{version:row.version,status,note,interviewAt}});if(selected)await loadApplications(selected);});
 }
 async function hire(row:Candidate){
  if(!selected)return;
  let riderKind:string|undefined,vehicle:string|undefined;
  if(selected.role==="rider"){riderKind=(await requestText({title:"Rider category",description:"Enter in_house or contracted.",fieldLabel:"Category",required:true,maxLength:20}))??undefined;if(!riderKind)return;vehicle=(await requestText({title:"Vehicle",description:"Enter motorcycle, bicycle or car.",fieldLabel:"Vehicle",required:true,maxLength:20}))??undefined;if(!vehicle)return;}
  if(!await askConfirmation({title:"Convert approved applicant?",description:"Create an inactive "+label(selected.role)+" account at "+selected.locationName+" using "+row.name+"'s submitted details. Share the one-time activation code privately after identity verification.",confirmLabel:"Create staff invitation"}))return;
  await run(async()=>{setCode(null);const data=await api<{code:string;expiresAt:string}>("admin.recruitment.hire",{query:{id:row.id},body:{version:row.version,riderKind,vehicle}});setCode(data);await loadApplications(selected);});
 }
 return <section className="space-y-5">{dialog}
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Recruitment</h1><p className="text-sm text-muted-foreground">Publish vacancies, review applicants and provision approved hires.</p></div><Button disabled={busy||!directory} onClick={()=>start(null)}>Create vacancy</Button></header>
 {error&&<p role="alert" className="rounded-lg border p-3 text-destructive">{error}</p>}
 {show&&<form className="space-y-4 rounded-xl border bg-card p-5" onSubmit={e=>{e.preventDefault();void run(async()=>{const body={...form,closingAt:new Date(form.closingAt+"Z").toISOString()};await api(edit?"admin.recruitment.update":"admin.recruitment.create",{query:edit?{id:edit.id}:undefined,body:edit?{...body,version:edit.version}:body});setShow(false);await load();});}}>
 <h2 className="font-semibold">{edit?"Edit vacancy":"New vacancy"}</h2>
 <div className="grid gap-3 sm:grid-cols-2"><label>Job title<Input required value={form.title} maxLength={120} onChange={e=>update("title",e.target.value)}/></label><label>Role<select className="block w-full rounded-md border bg-background p-2" value={form.role} onChange={e=>update("role",e.target.value)}>{["rider","cashier","inventory_manager"].map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label><label>Branch<select required className="block w-full rounded-md border bg-background p-2" value={form.locationId} onChange={e=>update("locationId",e.target.value)}><option value="">Select active branch</option>{directory?.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Employment<select className="block w-full rounded-md border bg-background p-2" value={form.employmentType} onChange={e=>update("employmentType",e.target.value)}>{["full_time","part_time","contract"].map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label><label>Closing date (Ghana time)<Input type="datetime-local" required value={form.closingAt} onChange={e=>update("closingAt",e.target.value)}/></label><label>Status<select className="block w-full rounded-md border bg-background p-2" value={form.status} onChange={e=>update("status",e.target.value)}>{["draft","open","closed"].map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label></div>
 <label>Description<Textarea required minLength={20} maxLength={6000} value={form.description} onChange={e=>update("description",e.target.value)}/></label><label>Requirements<Textarea required minLength={10} maxLength={4000} value={form.requirements} onChange={e=>update("requirements",e.target.value)}/></label>
 <div className="flex gap-2"><Button variant="outline" type="button" disabled={busy} onClick={()=>setShow(false)}>Cancel</Button><Button type="submit" disabled={busy}>Save vacancy</Button></div></form>}
 <div className="grid gap-3 md:grid-cols-2">{directory?.vacancies.map(v=><article className="space-y-2 rounded-xl border p-4" key={v.id}><h2 className="font-semibold">{v.title}</h2><p className="text-sm">{v.locationName} · {v.status} · {v._count.applications} applications</p><div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>start(v)}>Edit</Button><Button disabled={busy} onClick={()=>void run(async()=>{setSelected(v);setRows([]);setCode(null);await loadApplications(v)})}>View applicants</Button></div></article>)}</div>
 {directory?.vacancies.length===0&&<p className="rounded-xl border p-6">No vacancies yet. Create a vacancy to advertise a position.</p>}
 {selected&&<section className="space-y-3"><h2 className="text-lg font-semibold">Applications: {selected.title}</h2>{code&&<div className="space-y-2 rounded-lg border p-4"><p className="font-semibold">Private one-time activation code</p><p className="break-all font-mono text-sm">{code.code}</p><p>Expires {code.expiresAt}. Share privately after verification. Do not publish the code.</p><Button variant="outline" onClick={()=>setCode(null)}>Hide code</Button></div>}{rows.length===0&&<p>No applications yet.</p>}{rows.map(r=><article className="space-y-2 rounded-xl border p-4" key={r.id}><h3 className="font-semibold">{r.name} · {label(r.status)}</h3><p className="text-sm">{r.email} · {r.phone} · {r.locality}</p><p className="whitespace-pre-wrap text-sm">{r.experience}</p>{r.reviewNote&&<p className="text-sm text-muted-foreground">Review: {r.reviewNote}</p>}<div className="flex flex-wrap gap-2">{(recruitmentTransitions[r.status]??[]).map(status=><Button variant="outline" disabled={busy} key={status} onClick={()=>void review(r,status)}>{label(status)}</Button>)}{r.status==="approved"&&<Button disabled={busy} onClick={()=>void hire(r)}>Convert to {label(selected.role)}</Button>}</div></article>)}</section>}
 </section>;
}

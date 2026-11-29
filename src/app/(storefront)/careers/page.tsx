"use client";
import {formatGhanaDateTime} from "@/lib/ghana-date";
import {useEffect,useRef,useState} from "react";
import {api} from "@/services/client";
import {resolveClientAdapter} from "@/services/adapters/browser";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import Link from "next/link";
type Vacancy={id:string;title:string;role:string;locationName:string;description:string;requirements:string;employmentType:string;closingAt:string};
export default function Careers(){
 const [vacancies,setVacancies]=useState<Vacancy[]|null>(null),[selected,setSelected]=useState<Vacancy|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[received,setReceived]=useState(false);
 const pending=useRef(false);
 const [search,setSearch]=useState(""),[employment,setEmployment]=useState("all");
 const visible=vacancies?.filter(v=>new Date(v.closingAt).getTime()>Date.now()&&(employment==="all"||v.employmentType===employment)&&[v.title,v.locationName,v.description].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())))??[];
 useEffect(()=>{if(resolveClientAdapter().kind!=="http:api"){setVacancies([]);return;}let live=true;api<Vacancy[]>("careers.list").then(v=>{if(live)setVacancies(v)}).catch(()=>{if(live)setError("Vacancies could not be loaded. Refresh to retry.")});return()=>{live=false};},[]);
 async function apply(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!selected||pending.current)return;if(new Date(selected.closingAt).getTime()<=Date.now()){setError("Applications for this vacancy have closed. Please choose another open position.");return;}pending.current=true;setBusy(true);setError("");
  const data=new FormData(e.currentTarget);
  try{if(resolveClientAdapter().kind!=="http:api")throw Error("Applications are not available in demo mode.");
   await api("careers.apply",{query:{id:selected.id},body:{name:String(data.get("name")),email:String(data.get("email")),phone:String(data.get("phone")),locality:String(data.get("locality")),experience:String(data.get("experience")),consent:data.get("consent")==="on"}});setReceived(true);
  }catch(e){setError(e instanceof Error?e.message:"Application could not be submitted.");}finally{pending.current=false;setBusy(false);}
 }
 return <div className="mx-auto max-w-5xl space-y-6 px-4 py-12">
 <header className="rounded-2xl bg-[color:var(--brand-green-deep)] p-8 text-white"><p className="text-sm font-semibold text-brand-amber">Careers at Variety Groceries</p><h1 className="mt-3 font-serif text-4xl font-bold">Grow with us</h1><p className="mt-3 max-w-xl text-white/80">Explore current opportunities and apply directly. Our recruitment team reviews every application before inviting successful candidates to the next stage.</p></header>
 {error&&<p role="alert" className="rounded-lg border p-3 text-destructive">{error}</p>}
 {!received&&!selected&&!!vacancies?.length&&<div className="grid gap-3 sm:grid-cols-2"><Input aria-label="Search vacancies" placeholder="Search job title or branch" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Employment type" className="rounded-md border bg-background p-2" value={employment} onChange={e=>setEmployment(e.target.value)}><option value="all">All employment types</option><option value="full_time">Full time</option><option value="part_time">Part time</option><option value="contract">Contract</option></select></div>}
 {received?<section role="status" className="space-y-3 rounded-xl border p-6"><h2 className="text-xl font-semibold">Application received</h2><p>Our administration will review your application and contact you if shortlisted. This is not an offer of employment or a staff account.</p><Button onClick={()=>{setReceived(false);setSelected(null)}}>Back to vacancies</Button></section>:selected?<form onSubmit={apply} className="space-y-4 rounded-xl border bg-card p-6">
 <h2 className="text-xl font-semibold">Apply: {selected.title}</h2><p className="text-sm text-muted-foreground">{selected.locationName}</p>
 <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-2 text-sm">Full name<Input name="name" required minLength={2} maxLength={120}/></label><label className="space-y-2 text-sm">Email<Input name="email" type="email" required maxLength={254}/></label><label className="space-y-2 text-sm">Mobile number<Input name="phone" type="tel" placeholder="024 123 4567" required maxLength={20}/></label><label className="space-y-2 text-sm">Town / locality<Input name="locality" required maxLength={160}/></label></div>
 <label className="block space-y-2 text-sm">Relevant experience and qualifications<Textarea name="experience" minLength={10} maxLength={3000} required rows={5}/></label>
 <aside className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm"><h3 className="font-semibold">Your application information</h3><p>Your name, contact details, locality and experience are submitted to the recruitment administration for review. If selected, these details may be reused for staff onboarding after an explicit hiring decision.</p><p>Do not include identity numbers, bank information, passwords or sensitive documents in your application. Use the company’s published <Link href="/help" className="underline">support contacts</Link> to ask about correcting or withdrawing an application. See also the <Link href="/privacy" className="underline">privacy notice</Link>.</p></aside><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-1"/><span>I agree that Variety Groceries may use my submitted information to assess this application and contact me for recruitment.</span></label>
 <div className="flex gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>setSelected(null)}>Cancel</Button><Button disabled={busy} type="submit">{busy?"Submitting…":"Submit application"}</Button></div>
 </form>:vacancies===null&&!error?<p>Loading vacancies…</p>:vacancies?.length?<section className="grid gap-4 md:grid-cols-2">{visible.length===0&&<p className="rounded-xl border p-5 text-muted-foreground">No vacancies match your search. Try another keyword or employment type.</p>}{visible.map(v=><article key={v.id} className="space-y-3 rounded-xl border bg-card p-5"><h2 className="text-xl font-semibold">{v.title}</h2><p className="text-sm text-muted-foreground">{v.locationName} · {v.employmentType.replaceAll("_"," ")}</p><p className="whitespace-pre-wrap text-sm">{v.description}</p><h3 className="font-semibold">Requirements</h3><p className="whitespace-pre-wrap text-sm">{v.requirements}</p><p className="text-xs">Closes {formatGhanaDateTime(v.closingAt)}</p><Button onClick={()=>{setSelected(v);setError("")}}>Apply now</Button></article>)}</section>:!error?<section className="rounded-xl border p-8 text-center"><h2 className="font-semibold">No open vacancies at the moment</h2><p className="mt-2 text-muted-foreground">Check this page for future opportunities.</p></section>:null}
 </div>;
}

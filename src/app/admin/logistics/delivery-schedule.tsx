"use client";
import {useState,useRef} from "react";
import {apiOps,ApiError} from "@/services/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {deliverySlotScheduleCommandSchema,type DeliverySlotScheduleCommand,type DeliverySlotScheduleWorkspace} from "../../../../packages/contracts/src/delivery-slot-schedule";
export function DeliverySchedulePanel(){
 const [zones,setZones]=useState<{id:string;name:string}[]>([]),[zone,setZone]=useState(""),[data,setData]=useState<DeliverySlotScheduleWorkspace|null>(null),[page,setPage]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[uncertain,setUncertain]=useState(false);
 const [action,setAction]=useState("schedule"),[day,setDay]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState(""),[capacity,setCapacity]=useState(""),[retire,setRetire]=useState(""),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false);
 const lock=useRef(false),retry=useRef<{body:DeliverySlotScheduleCommand;key:string}|null>(null);
 const disabled=busy||uncertain;
 async function zonesLoad(){if(lock.current||retry.current)return;lock.current=true;setBusy(true);setError("");try{const rows=await apiOps.deliveryScheduleZones();setZones(rows);if(!rows.length)setMessage("No active scheduled-delivery zones. Verify the operating configuration.");}catch(e){setError(e instanceof Error?e.message:"Delivery zones unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function load(id=zone,n=page){if(!id||lock.current||retry.current)return;lock.current=true;setBusy(true);setError("");setData(null);try{const result=await apiOps.deliverySchedule(id,n);setData(result);setPage(n);}catch(e){setError(e instanceof Error?e.message:"Delivery schedule unavailable.");}finally{lock.current=false;setBusy(false);}}
 async function submit(){
  if(lock.current||(!retry.current&&!data?.commandsEnabled))return;
  if(!retry.current){
   const detail=action==="schedule"?{startsAt:day+"T"+start+":00Z",endsAt:day+"T"+end+":00Z",capacity:Number(capacity)}:{slotId:retire,expectedCapacity:data?.rows.find(r=>r.id===retire)?.capacity};
   const p=deliverySlotScheduleCommandSchema.safeParse({action,zoneId:zone,...detail,note,confirmedCapacity:confirmed});
   if(!p.success){setError("Enter a valid schedule or select an eligible slot and confirm actual staffing capacity.");return;}
   retry.current={body:p.data,key:crypto.randomUUID()};
  }
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{
   const result=await apiOps.deliveryScheduleCommand(retry.current.body,retry.current.key);
   retry.current=null;setUncertain(false);setConfirmed(false);setNote("");setRetire("");setMessage(result.active?"Delivery capacity recorded.":"Delivery slot retired. Existing history preserved.");
   setData(null);
   try{setData(await apiOps.deliverySchedule(zone,page));}catch{setError("Command recorded. Refresh to verify the current schedule.");}
  }catch(e){
   const definite=e instanceof ApiError&&["VALIDATION_FAILED","FORBIDDEN","UNAUTHENTICATED","NOT_FOUND","CONFLICT","IDEMPOTENCY_CONFLICT","FEATURE_DISABLED"].includes(e.code);
   if(definite){retry.current=null;setUncertain(false);setData(null);setError((e as Error).message+" Refresh schedule before another command.");}
   else{setUncertain(true);setError((e instanceof Error?e.message:"Outcome uncertain.")+" Retry the unchanged request.");}
  }finally{lock.current=false;setBusy(false);}
 }
 const eligible=data?.rows.filter(r=>r.active&&r.activeBookings===0&&r.startsAt>new Date().toISOString())??[];
 return <section className="space-y-3 rounded-xl border bg-card p-4">
 <div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-serif text-xl font-bold">Delivery capacity schedule</h2><p className="text-sm text-muted-foreground">Ghana time (UTC). Record only confirmed operating capacity; never cancel existing bookings here.</p></div><Button type="button" variant="outline" disabled={disabled} onClick={()=>void zonesLoad()}>Load delivery zones</Button></div>
 <div className="flex flex-wrap gap-2"><select aria-label="Delivery zone" className="min-w-0 flex-1 h-10 rounded border bg-background px-2" disabled={disabled} value={zone} onChange={e=>{setZone(e.target.value);setPage(1);setData(null);setRetire("");setConfirmed(false);}}><option value="">Select delivery zone</option>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select><Button type="button" disabled={disabled||!zone} onClick={()=>void load()}>Load schedule</Button></div>
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{message&&<p role="status" className="text-sm">{message}</p>}
 {data&&<><p className="text-sm">{data.zoneName} · {data.serviceHours} · {data.slotsPerDay} slots/day · {data.slotPolicy}</p>{!data.commandsEnabled&&<p className="rounded border p-2">Delivery schedule commands are disabled. Read-only capacity.</p>}
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{["Date","Window (UTC)","Capacity","Active bookings","Status"].map(h=><th className="p-2 text-left whitespace-nowrap" key={h}>{h}</th>)}</tr></thead><tbody>{data.rows.map(r=><tr className="border-t" key={r.id}><td className="p-2 whitespace-nowrap">{r.startsAt.slice(0,10).split("-").reverse().join("-")}</td><td className="p-2 whitespace-nowrap">{r.startsAt.slice(11,16)}–{r.endsAt.slice(11,16)}</td><td className="p-2">{r.capacity}</td><td className="p-2">{r.activeBookings}</td><td className="p-2">{r.active?"Active":"Retired"}</td></tr>)}</tbody></table>{!data.rows.length&&<p className="p-2 text-sm">No future or currently running slots.</p>}</div>
 <nav aria-label="Delivery schedule pages" className="flex justify-between"><Button variant="outline" disabled={disabled||page===1} onClick={()=>void load(zone,page-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={disabled||!data.nextPage} onClick={()=>void load(zone,page+1)}>Next</Button></nav>{data.limitReached&&<p className="text-sm">Schedule review limit reached.</p>}
 </>}
 {(data?.commandsEnabled||uncertain)&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
 <label>Action<select aria-label="Schedule action" className="block h-10 w-full rounded border bg-background px-2" disabled={disabled} value={action} onChange={e=>{setAction(e.target.value);setConfirmed(false);}}><option value="schedule">Schedule new capacity</option><option value="retire">Retire unbooked slot</option></select></label>
 {action==="schedule"?<div className="grid gap-2 sm:grid-cols-2"><label>Date<Input type="date" aria-label="Slot date" required disabled={disabled} value={day} onChange={e=>setDay(e.target.value)}/></label><label>Capacity<Input type="number" aria-label="Confirmed capacity" min={1} max={1000} required disabled={disabled} value={capacity} onChange={e=>setCapacity(e.target.value)}/></label><label>Start time<Input type="time" aria-label="Start time" required disabled={disabled} value={start} onChange={e=>setStart(e.target.value)}/></label><label>End time<Input type="time" aria-label="End time" required disabled={disabled} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>:<label>Eligible slot<select aria-label="Eligible slot" className="block h-10 w-full rounded border bg-background px-2" disabled={disabled} required value={retire} onChange={e=>setRetire(e.target.value)}><option value="">Select unbooked future slot</option>{eligible.map(r=><option key={r.id} value={r.id}>{r.startsAt.slice(0,16).replace("T"," ")} · capacity {r.capacity}</option>)}</select></label>}
 <label>Operational evidence<Textarea aria-label="Operational evidence" required minLength={8} maxLength={500} disabled={disabled} value={note} onChange={e=>setNote(e.target.value)}/></label><label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm actual operating capacity or approved unbooked retirement.</label>
 <Button type="submit" disabled={busy||(!uncertain&&!confirmed)}>{busy?"Verifying…":uncertain?"Retry unchanged request":"Record schedule"}</Button></form>}
 </section>;
}

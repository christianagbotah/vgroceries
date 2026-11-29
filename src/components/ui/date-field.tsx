"use client";
import {useId,useRef,useState} from "react";
import {CalendarDays} from "lucide-react";
import {Calendar} from "@/components/ui/calendar";
import {Popover,PopoverTrigger,PopoverContent} from "@/components/ui/popover";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {cn} from "@/lib/utils";
import {calendarDayValue,displayCalendarDay,parseCalendarDay} from "@/lib/ghana-date";

type Props={id?:string;name?:string;value:string;onValueChange:(value:string)=>void;className?:string;disabled?:boolean;required?:boolean;min?:string;max?:string;type?:"date"|"datetime-local";step?:number|string;"aria-label"?:string};
export function DateField({id,name,value,onValueChange,className,disabled,required,min,max,type="date",step,"aria-label":ariaLabel}:Props){
 const uid=useId(),fieldId=id??uid,trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[day,setDay]=useState(""),[time,setTime]=useState("");
 const hasTime=type==="datetime-local",seconds=String(step)==="1";
 const minDay=min?.slice(0,10),maxDay=max?.slice(0,10);
 const earliest=parseCalendarDay(minDay??"1900-01-01")??new Date(1900,0,1);
 const latest=parseCalendarDay(maxDay??"2099-12-31")??new Date(2099,11,31);
 function toggle(next:boolean){if(next){setDay(value.slice(0,10));setTime(value.includes("T")?value.split("T")[1].slice(0,seconds?8:5):"");}setOpen(next);}
 function commit(next:string){onValueChange(next);setOpen(false);}
 const timeOk=(seconds?/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/:/^([01]\d|2[0-3]):[0-5]\d$/).test(time);
 const combined=day+"T"+time;
 const validTime=!!parseCalendarDay(day)&&timeOk&&(!min||combined>=min)&&(!max||combined<=max);
 const display=displayCalendarDay(value.slice(0,10));
 const selected=parseCalendarDay(day);
 return <div className="relative min-w-0">
 <Popover open={open} onOpenChange={toggle}>
  <PopoverTrigger asChild><button ref={trigger} id={fieldId} type="button" disabled={disabled} aria-label={ariaLabel} aria-required={required} className={cn("border-input bg-background flex h-9 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",!display&&"text-muted-foreground",className)}><span>{display?display+(hasTime&&value.includes("T")?" "+value.split("T")[1].slice(0,seconds?8:5):""):"dd-mm-yyyy"+(hasTime?" · hh:mm":"")}</span><CalendarDays className="size-4 shrink-0 text-muted-foreground"/></button></PopoverTrigger>
  <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-0" aria-label="Select date">
   <Calendar mode="single" captionLayout="dropdown" selected={selected} defaultMonth={selected??(earliest>new Date()?earliest:latest<new Date()?latest:new Date())} startMonth={earliest} endMonth={latest} disabled={[{before:earliest},{after:latest}]} onSelect={date=>{if(!date)return;const next=calendarDayValue(date);setDay(next);if(!hasTime)commit(next);}}/>
   {hasTime&&<div className="space-y-2 border-t p-3"><label htmlFor={fieldId+"-time"} className="text-sm font-medium">Time (24-hour)</label><Input id={fieldId+"-time"} type="time" step={seconds?1:60} value={time} onChange={e=>setTime(e.target.value)}/><Button type="button" className="w-full" disabled={!validTime} onClick={()=>commit(combined)}>Apply date and time</Button></div>}
   {!required&&<div className="border-t p-2"><Button type="button" variant="ghost" className="w-full" onClick={()=>commit("")}>Clear date</Button></div>}
  </PopoverContent>
 </Popover>
 <input type="text" tabIndex={-1} aria-hidden="true" className="sr-only" name={name} value={value} onChange={()=>{}} disabled={disabled} required={required} onInvalid={e=>{e.preventDefault();trigger.current?.focus();toggle(true);}}/>
 </div>;
}

/** Display dates in Ghana's calendar convention; keep ISO values at the API boundary. */
export function parseCalendarDay(value:string):Date|undefined {
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 if(!m)return undefined;
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
 const date=new Date(0);date.setHours(12,0,0,0);date.setFullYear(year,month-1,day);
 return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day?date:undefined;
}
export function calendarDayValue(date:Date):string {
 return String(date.getFullYear()).padStart(4,"0")+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
export function displayCalendarDay(value:string):string {
 const date=parseCalendarDay(value);
 return date?value.slice(8,10)+"-"+value.slice(5,7)+"-"+value.slice(0,4):"";
}
export function formatGhanaDate(value:string):string{
 const day=displayCalendarDay(value);
 if(day)return day;
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return "—";
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "—";
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Accra",day:"2-digit",month:"2-digit",year:"numeric"}).formatToParts(date);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return part("day")+"-"+part("month")+"-"+part("year");
}
export function formatGhanaDateTime(value:string,seconds=false):string{
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "—";
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Accra",hour:"2-digit",minute:"2-digit",...(seconds?{second:"2-digit"}:{}),hourCycle:"h23"}).formatToParts(date);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return formatGhanaDate(value)+" "+part("hour")+":"+part("minute")+(seconds?":"+part("second"):"");
}

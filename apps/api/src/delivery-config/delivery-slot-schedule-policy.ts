/** Scheduling is explicitly approved for actual Ghana delivery capacity. No invented slots. */
const clock=/^(\d{2}):(\d{2})$/;
function minute(v:string){const m=clock.exec(v);if(!m||Number(m[1])>23||Number(m[2])>59)throw new Error("Unverified service hours.");return Number(m[1])*60+Number(m[2]);}
export function validateDeliverySlotWindow(start:Date,end:Date,now:Date,serviceHours:string,slotsPerDay:number){
 const values=[start,end,now];if(values.some(d=>!Number.isFinite(d.getTime())))throw new Error("Invalid time.");
 if(!Number.isInteger(slotsPerDay)||slotsPerDay<1||slotsPerDay>48)throw new Error("Verified daily slot limit required.");
 const parts=serviceHours.trim().split(/\s*[-–]\s*/);if(parts.length!==2)throw new Error("Verified service hours required.");
 const open=minute(parts[0]),close=minute(parts[1]);if(open>=close)throw new Error("Same-day service hours required.");
 const a=start.toISOString(),b=end.toISOString(),day=a.slice(0,10);
 if(start<=now||end<=start||start.getTime()-now.getTime()>90*86400000||b.slice(0,10)!==day||start.getUTCSeconds()!==0||end.getUTCSeconds()!==0||start.getUTCMilliseconds()!==0||end.getUTCMilliseconds()!==0)throw new Error("Future same-day minute window within 90 days required.");
 if(minute(a.slice(11,16))<open||minute(b.slice(11,16))>close)throw new Error("Slot outside approved Ghana service hours.");
 return {dayStart:new Date(day+"T00:00:00.000Z"),dayEnd:new Date(new Date(day+"T00:00:00.000Z").getTime()+86400000)};
}

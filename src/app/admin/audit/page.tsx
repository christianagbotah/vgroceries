"use client";
import {formatGhanaDateTime} from "@/lib/ghana-date";
import {useState} from "react";
import {api,apiOps} from "@/services/client";
import {resolveClientAdapter} from "@/services/adapters/browser";
import {useApiData} from "@/features/staff/admin-data";
import {LoadingState,ErrorState,EmptyState} from "@/components/shared/states";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {ScrollText,Search} from "lucide-react";
type Row={id:string;atLabel:string;actorId:string;action:string;entityId:string};
type Page={rows:Row[];page:number;pageSize:number;hasNext:boolean;limitReached:boolean;demo?:boolean};
async function loadPage(q:string,page:number):Promise<Page>{
 if(resolveClientAdapter().kind==="http:api")return api<Page>("admin.audit.verified",{query:{q,page}});
 const rows=await apiOps.auditEvents(q||undefined);
 const pageSize=50;
 return {rows:rows.slice((page-1)*pageSize,page*pageSize).map(row=>({id:row.id,atLabel:row.atLabel,actorId:row.actorName,action:row.action,entityId:row.entityId})),page,pageSize,hasNext:rows.length>page*pageSize,limitReached:false,demo:true};
}
export default function AdminAuditPage(){
 const [input,setInput]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const {data,loading,error,reload}=useApiData(()=>loadPage(q,page),[q,page]);
 return <section className="space-y-4">
 <header className="flex flex-wrap justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Audit log</h1><p className="text-sm text-muted-foreground">Read-only event history. Raw details, contact data and credentials are not included.</p></div><Button variant="outline" onClick={reload} disabled={loading}>Refresh</Button></header>
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQ(input.trim());setPage(1)}}>
 <div className="relative min-w-0 flex-1 max-w-md"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden/><Input className="h-11 pl-9" type="search" aria-label="Search audit events" placeholder="Action or exact actor / entity ID" maxLength={100} value={input} onChange={e=>setInput(e.target.value)}/></div><Button type="submit">Search</Button><Button type="button" variant="outline" onClick={()=>{setInput("");setQ("");setPage(1)}}>Clear</Button></form>
 {data?.demo&&<p role="status" className="rounded-lg border p-3 text-sm">Demonstration data — not the production audit log.</p>}
 {loading?<LoadingState rows={6} label="Loading audit events"/>:error?<ErrorState message={error} onRetry={reload}/>:!data?.rows.length?<EmptyState icon={ScrollText} title="No audit events match"/>:<ol className="space-y-2">{data.rows.map(row=><li key={row.id} className="rounded-xl border bg-card p-4 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all font-mono font-semibold text-primary">{row.action}</span><time className="text-xs text-muted-foreground">{data.demo?row.atLabel:formatGhanaDateTime(row.atLabel)+" UTC"}</time></div><dl className="mt-2 grid gap-1 text-xs"><div className="break-all"><dt className="inline text-muted-foreground">Actor: </dt><dd className="inline font-mono">{row.actorId}</dd></div><div className="break-all"><dt className="inline text-muted-foreground">Entity: </dt><dd className="inline font-mono">{row.entityId}</dd></div></dl></li>)}</ol>}
 {data?.limitReached&&<p className="text-sm text-muted-foreground">Search for a specific action or identifier to narrow the results.</p>}
 <nav aria-label="Audit pages" className="flex flex-wrap items-center justify-between gap-2"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="outline" disabled={loading||!!error||!data?.hasNext} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>
 </section>;
}

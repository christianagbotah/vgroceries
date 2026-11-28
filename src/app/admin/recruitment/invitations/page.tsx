"use client";
import {useState,useRef,useCallback,useEffect} from "react";
import Link from "next/link";
import {api} from "@/services/client";
import {requireRealAdminTransport} from "@/features/staff/configuration/client";
import {useAppDialog} from "@/components/shared/app-dialog";
import {Button} from "@/components/ui/button";
type Row={userId:string;name:string;role:string;locationId:string;expiresAt:string;revision:string;status:"pending"|"expired"|"revoked"};
type Directory={invitations:Row[];capped:boolean};
export default function RecruitmentInvitations(){
 const [data,setData]=useState<Directory|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [issued,setIssued]=useState<{code:string;expiresAt:string;name:string}|null>(null);
 const pending=useRef(false);
 const {askConfirmation,dialog}=useAppDialog("recruitment-invitations");
 const load=useCallback(async()=>{try{requireRealAdminTransport();setData(await api<Directory>("admin.recruitment.invitations"));}catch(e){setError(e instanceof Error?e.message:"Could not load invitations.");}},[]);
 useEffect(()=>{void load()},[load]);
 async function act(row:Row,action:"reissue"|"revoke"){
  if(pending.current||issued)return;
  pending.current=true;setBusy(true);setError("");
  try{
   if(!await askConfirmation({title:action==="reissue"?"Replace activation code?":"Revoke activation code?",description:"The existing code for "+row.name+" will no longer work. The approved role and branch remain unchanged.",confirmLabel:action==="reissue"?"Replace code":"Revoke code"}))return;
   requireRealAdminTransport();
   const result=await api<{code?:string;expiresAt?:string}>("admin.recruitment.invitation-action",{query:{id:row.userId},body:{action,revision:row.revision}});
   if(action==="reissue"&&result.code&&result.expiresAt)setIssued({code:result.code,expiresAt:result.expiresAt,name:row.name});
  }catch(e){setError(e instanceof Error?e.message:"Invitation could not be updated. Refresh before retrying.");}
  finally{await load();pending.current=false;setBusy(false);}
 }
 return <section className="max-w-5xl space-y-4">{dialog}<header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-serif text-2xl font-bold">Staff invitations</h1><p className="text-sm text-muted-foreground">Manage unaccepted recruitment invitations without changing the approved identity, role or branch.</p></div><Button asChild variant="outline"><Link href="/admin/recruitment">Recruitment</Link></Button></header>
 {error&&<p role="alert" className="rounded-lg border p-3 text-destructive">{error}</p>}
 {issued&&<section role="status" className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Replacement code for {issued.name}</h2><p>Share privately with the verified recipient. Expires {new Date(issued.expiresAt).toLocaleString("en-GB",{timeZone:"Africa/Accra"})} GMT.</p><p className="break-all rounded-md bg-muted p-3 font-mono">{issued.code}</p><Button onClick={()=>setIssued(null)}>Done — hide code</Button></section>}
 <Button variant="outline" disabled={busy} onClick={()=>{setError("");void load()}}>Refresh invitations</Button>
 {data?.capped&&<p role="status" className="text-sm text-muted-foreground">Showing the latest 100 unaccepted invitations.</p>}
 {!data&&!error?<p>Loading invitations…</p>:data?.invitations.length===0?<p className="rounded-xl border p-5">No unaccepted recruitment invitations.</p>:null}
 <ul className="space-y-2">{data?.invitations.map(row=><li key={row.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"><div><p className="font-semibold">{row.name}</p><p className="text-sm capitalize">{row.role.replaceAll("_"," ")} · {row.status}</p><p className="text-xs text-muted-foreground">Expires {new Date(row.expiresAt).toLocaleString("en-GB",{timeZone:"Africa/Accra"})} GMT</p></div><div className="flex flex-wrap gap-2"><Button disabled={busy||!!issued} onClick={()=>void act(row,"reissue")}>Replace code</Button><Button variant="outline" disabled={busy||!!issued||row.status==="revoked"} onClick={()=>void act(row,"revoke")}>Revoke</Button></div></li>)}</ul></section>;
}

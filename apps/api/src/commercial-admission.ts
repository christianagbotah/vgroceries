import {constants} from "node:fs";
import {lstat,open} from "node:fs/promises";
import type {ApiConfig} from "./config";
import {ApiProblem} from "./http/errors";
import {verifyCommerceEntitlement} from "./commerce-entitlement";
const MAX_BYTES=16384;
/** Atomic operator-owned bundle; do not trust request fields, client storage,
 * application-written files, symlinks or a stale in-process licence cache. */
export async function readOperatorEntitlement(path:string,ownerUid=0):Promise<unknown>{
 if(!path.startsWith("/")||path.split("/").some(p=>p===".."||p==="."))throw Error("Invalid entitlement path");
 const parents=path.split("/").slice(1,-1);
 let prefix="";
 for(const part of parents){
  prefix+="/"+part;
  const stat=await lstat(prefix);
  if(!stat.isDirectory()||stat.uid!==ownerUid||(stat.mode&0o022)!==0)throw Error("Untrusted entitlement directory");
 }
 const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=await file.stat();
  if(!stat.isFile()||stat.uid!==ownerUid||(stat.mode&0o022)!==0||stat.size<1||stat.size>MAX_BYTES)throw Error("Untrusted entitlement file");
  const bytes=Buffer.alloc(MAX_BYTES+1);
  let size=0;
  while(size<bytes.length){
   const read=await file.read(bytes,size,bytes.length-size,size);
   if(read.bytesRead===0)break;
   size+=read.bytesRead;
  }
  if(size!==stat.size||size>MAX_BYTES)throw Error("Entitlement changed during read");
  return JSON.parse(bytes.subarray(0,size).toString("utf8"));
 }finally{await file.close()}
}
export async function assertCommercialAdmission(config:Pick<ApiConfig,"installationBinding">,module:"storefront"|"pos"):Promise<void>{
 const binding=config.installationBinding;
 if(!binding)return; // Established non-SaaS installation remains unchanged.
 try{
  const code=binding.slug.replaceAll("-","_");
  const input=await readOperatorEntitlement("/etc/lightworld/icommerceplux/"+code+"/entitlement.json");
  const result=verifyCommerceEntitlement(input,binding,Math.floor(Date.now()/1000));
  if(result?.modules.includes(module))return;
 }catch{/* Missing, expired, untrusted, revoked or malformed: fail closed. */}
 throw new ApiProblem(403,"SUBSCRIPTION_REQUIRED","This operation requires an active company subscription with the appropriate module.");
}

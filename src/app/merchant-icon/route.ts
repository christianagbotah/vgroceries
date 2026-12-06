import {getPublicBusinessIdentity} from "@/services/server-data";
export const dynamic="force-dynamic";
const generic='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#136f65"/><path fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" d="M17 25h30l-3 23H20zM25 25v-5a7 7 0 0 1 14 0v5"/></svg>';
export async function GET(){
 const identity=await getPublicBusinessIdentity();
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 if(identity.logoDataUrl){
  const bytes=Buffer.from(identity.logoDataUrl.slice("data:image/webp;base64,".length),"base64");
  if(bytes.length>=12&&bytes.length<=131072&&bytes.subarray(0,4).toString("ascii")==="RIFF"&&bytes.subarray(8,12).toString("ascii")==="WEBP")
   return new Response(Uint8Array.from(bytes),{headers:{...headers,"Content-Type":"image/webp"}});
 }
 if(identity.businessName==="Variety Groceries"&&process.env.ICOMMERCEPLUX_TENANT_HOSTNAME===undefined)
  return new Response(null,{status:302,headers:{...headers,Location:"/brand/variety-mark.svg"}});
 return new Response(generic,{headers:{...headers,"Content-Type":"image/svg+xml","Content-Security-Policy":"default-src 'none'; sandbox"}});
}

import { createHash } from "node:crypto";
import sharp from "sharp";
import { MAX_BUSINESS_LOGO_BYTES, brandPaletteSchema, type BrandPalette, type BusinessBrandingView } from "@variety/contracts";
import { ApiProblem } from "../http/errors";
import { Database } from "../database/database";

export const MAX_LOGO_UPLOAD_BYTES=2*1024*1024;
export async function normalizeBusinessLogo(input:Buffer):Promise<Buffer>{
 if(!input.length||input.length>MAX_LOGO_UPLOAD_BYTES)
  throw new ApiProblem(400,"VALIDATION_FAILED","Logo must be a PNG, JPEG or WebP image up to 2 MiB.");
 try{
  // Reject executable/vector formats before decoding. The decoder is also
  // bounded by dimensions and may never preserve metadata or animation.
  const png=input.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=input[0]===255&&input[1]===216&&input[2]===255;
  const webp=input.subarray(0,4).toString("ascii")==="RIFF"&&input.subarray(8,12).toString("ascii")==="WEBP";
  if(!png&&!jpeg&&!webp)throw Error("Unsupported image signature");
  const options={failOn:"error" as const,limitInputPixels:16_000_000};
  const info=await sharp(input,options).metadata();
  if(!info.format||!["png","jpeg","webp"].includes(info.format)||!info.width||!info.height||
     info.width>4096||info.height>4096||(info.pages??1)!==1)throw Error("Unsupported image dimensions or format");
  const result=await sharp(input,options).rotate().resize({width:640,height:256,fit:"inside",withoutEnlargement:true})
    .webp({quality:85,effort:4}).toBuffer();
  if(result.length>MAX_BUSINESS_LOGO_BYTES)throw Error("Normalized logo exceeds limit");
  return result;
 }catch{
  throw new ApiProblem(400,"VALIDATION_FAILED","Use a valid non-animated PNG, JPEG or WebP logo within 4096 × 4096 pixels.");
 }
}
export function brandingView(row:{version:number;logo:Uint8Array|null;palette:string|null}|null):BusinessBrandingView{
 const palette=row?.palette==null?{}:{palette:brandPaletteSchema.parse(row.palette)};
 if(!row?.logo)return {version:row?.version??0,logoDataUrl:null,...palette};
 const bytes=Buffer.from(row.logo);
 if(bytes.length<12||bytes.length>MAX_BUSINESS_LOGO_BYTES||
    bytes.subarray(0,4).toString("ascii")!=="RIFF"||bytes.subarray(8,12).toString("ascii")!=="WEBP")
  throw new ApiProblem(503,"UNAVAILABLE","Business logo unavailable.");
 return {version:row.version,logoDataUrl:"data:image/webp;base64,"+bytes.toString("base64"),...palette};
}
export async function saveBusinessLogo(db:Database,version:number,logo:Buffer|null,actorId:string,requestId:string){
 return db.$transaction(async tx=>{
  // Existing singleton row serializes creation, replacement and removal
  // without accepting a tenant id from the client.
  const profile=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "BusinessProfile" WHERE "id"='main' FOR UPDATE`;
  if(profile.length!==1)throw new ApiProblem(503,"UNAVAILABLE","Business profile unavailable.");
  const previous=await tx.businessBranding.findUnique({where:{id:"main"}});
  if((previous?.version??0)!==version)throw new ApiProblem(409,"CONFLICT","Branding changed. Reload before saving.");
  const storedLogo=logo?Uint8Array.from(logo):null;
  const next=await tx.businessBranding.upsert({where:{id:"main"},
   create:{id:"main",logo:storedLogo,version:1},update:{logo:storedLogo,version:{increment:1}}});
  await tx.auditEvent.create({data:{actorId,requestId,action:logo?"business_branding.logo_updated":"business_branding.logo_removed",
   entityId:"main",details:{version:next.version,byteSize:logo?.length??0,sha256:logo?createHash("sha256").update(logo).digest("hex"):null}}});
  return brandingView(next);
 });
}

/** Same profile lock and version as logo updates: concurrent edits fail safely. */
export async function saveBusinessPalette(db:Database,version:number,palette:BrandPalette|null,actorId:string,requestId:string){
 return db.$transaction(async tx=>{
  const profile=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "BusinessProfile" WHERE "id"='main' FOR UPDATE`;
  if(profile.length!==1)throw new ApiProblem(503,"UNAVAILABLE","Business profile unavailable.");
  const previous=await tx.businessBranding.findUnique({where:{id:"main"}});
  if((previous?.version??0)!==version)throw new ApiProblem(409,"CONFLICT","Branding changed. Reload before saving.");
  const next=await tx.businessBranding.upsert({where:{id:"main"},create:{id:"main",palette,version:1},update:{palette,version:{increment:1}}});
  await tx.auditEvent.create({data:{actorId,requestId,action:"business_branding.palette_updated",entityId:"main",details:{version:next.version,palette}}});
  return brandingView(next);
 });
}

import {createPublicKey,verify} from "node:crypto";
import {z} from "zod";
import type {InstallationBinding} from "./installation-binding";
const code=z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/);
const epoch=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const count=z.number().int().min(1).max(1000000);
const fields=["version","purpose","product","tenant","slug","hostname","package","modules","users","branches","revision","state","issuedAt","expiresAt","paidUntil","graceUntil"] as const;
const claimsSchema=z.strictObject({
 version:z.literal(1),purpose:z.literal("lightworld_subscription_v1"),product:z.literal("icommerceplux"),
 tenant:z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
 slug:z.string().regex(/^[a-z][a-z0-9-]{1,21}[a-z0-9]$/),hostname:z.string().max(253),
 package:code,modules:z.array(code).max(100),users:count,branches:count,
 revision:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
 state:z.enum(["paid","trial","grace"]),issuedAt:epoch,expiresAt:epoch,paidUntil:epoch,graceUntil:epoch,
});
const localSchema=z.strictObject({
 minimumRevision:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),revoked:z.literal(false),
 publicKey:z.string().min(1).max(2048),
 envelope:z.strictObject({payload:z.string().regex(/^[A-Za-z0-9_-]{1,8192}$/),signature:z.string().regex(/^[A-Za-z0-9_-]{86}$/)}),
});
export type CommerceEntitlement=z.infer<typeof claimsSchema>;
/** Mirrors central canonical Ed25519 payload; never grants activation, identity,
 * role, financial, payment-provider or stock authority by itself. */
export function verifyCommerceEntitlement(input:unknown,binding:InstallationBinding,now:number):CommerceEntitlement|null{
 try{
  const {minimumRevision,publicKey,envelope}=localSchema.parse(input);
  if(!Number.isSafeInteger(now)||now<0)return null;
  const raw=Buffer.from(envelope.payload,"base64url"),sig=Buffer.from(envelope.signature,"base64url");
  if(raw.toString("base64url")!==envelope.payload||sig.toString("base64url")!==envelope.signature||sig.length!==64)return null;
  const key=createPublicKey(publicKey);
  if(key.asymmetricKeyType!=="ed25519"||!verify(null,raw,key,sig))return null;
  const p=claimsSchema.parse(JSON.parse(raw.toString("utf8")));
  if(!raw.equals(Buffer.from(JSON.stringify(Object.fromEntries(fields.map(f=>[f,p[f]]))),"utf8")))return null;
  if(p.tenant!==binding.tenantId||p.slug!==binding.slug||p.hostname!==binding.hostname||
    p.slug.includes("--")||p.hostname!==p.slug+"-commerce.lightworldtech.com"||p.revision<minimumRevision||
    new Set(p.modules).size!==p.modules.length)return null;
  if(p.issuedAt>now||p.expiresAt<=now||p.expiresAt<=p.issuedAt||p.expiresAt-p.issuedAt>86400||
    p.graceUntil<p.paidUntil||p.graceUntil-p.paidUntil>604800)return null;
  if(p.state==="grace"){
   if(now<p.paidUntil||p.expiresAt>p.graceUntil)return null;
  }else if(now>=p.paidUntil||p.expiresAt>p.paidUntil||(p.state==="trial"&&p.graceUntil!==p.paidUntil))return null;
  return p;
 }catch{return null}
}

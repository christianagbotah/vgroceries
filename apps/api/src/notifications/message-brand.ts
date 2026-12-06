import type {Prisma} from "@prisma/client";
import {publicBusinessIdentitySchema} from "@variety/contracts";
import {readInstallationBinding,assertInstallationDatabase,type InstallationDatabaseEvidence} from "../installation-binding";
export type MessageBrand={businessName:string;origin:string;legacy:boolean};
export const legacyMessageBrand:MessageBrand={businessName:"Variety Groceries",origin:"https://portal.varietygroceries.com",legacy:true};
export function messageBrand(businessName:string,hostname?:string):MessageBrand{
 const identity=publicBusinessIdentitySchema.parse({businessName});
 if(hostname!==undefined&&(!/^[a-z][a-z0-9-]{1,21}[a-z0-9]-commerce\.lightworldtech\.com$/.test(hostname)||hostname.includes("--")))throw Error("Invalid merchant notification origin");
 return {businessName:identity.businessName,origin:hostname?"https://"+hostname:legacyMessageBrand.origin,legacy:hostname===undefined&&identity.businessName===legacyMessageBrand.businessName};
}
export function messageHeaderName(brand:MessageBrand):string{
 return /^[A-Za-z0-9][A-Za-z0-9 &.'-]{0,59}$/.test(brand.businessName)?brand.businessName:"Merchant";
}
export function messageSmsName(brand:MessageBrand):string{
 return brand.businessName.replace(/[^\p{L}\p{N} &'-]/gu," ").replace(/\s+/g," ").trim().slice(0,60)||"Merchant";
}
export async function loadMessageBrand(tx:Prisma.TransactionClient,env:NodeJS.ProcessEnv=process.env):Promise<MessageBrand>{
 const binding=readInstallationBinding(env,(env.WEB_ORIGINS??"").split(",").map(v=>v.trim()).filter(Boolean),Number(env.PORT??""));
 const evidence=await tx.$queryRaw<InstallationDatabaseEvidence[]>`
 SELECT current_database()::text AS database,current_user::text AS role,
 session_user::text AS "sessionRole",
 (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolreplication
 OR pg_has_role(current_user,(SELECT datdba FROM pg_database WHERE datname=current_database()),'MEMBER')) AS privileged,
 b."tenantId",b.slug,b.hostname
 FROM pg_roles r LEFT JOIN "InstallationIdentity" b ON b.id='main'
 WHERE r.rolname=current_user`;
 if(evidence.length!==1)throw Error("Notification database identity unavailable");
 if(binding)assertInstallationDatabase(binding,evidence);
 else if(evidence[0].tenantId!==null)throw Error("Dedicated notification worker identity required");
 const profile=await tx.businessProfile.findUnique({where:{id:"main"},select:{businessName:true}});
 if(!profile)throw Error("Notification merchant identity unavailable");
 if(binding&&profile.businessName==="Variety Groceries")throw Error("Tenant initialization required");
 return messageBrand(profile.businessName,binding?.hostname);
}

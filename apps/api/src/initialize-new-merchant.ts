import {randomUUID} from "node:crypto";
import {z} from "zod";
import {loginRequestSchema,cmsHomepageContentSchema,cmsContentPagePublishedBodySchema} from "@variety/contracts";
import {businessProfileSchema} from "./admin-configuration/admin-configuration.schemas";
import {Database} from "./database/database";
import {hashPassword} from "./identity/crypto";
import type {ApiConfig} from "./config";

const profileSchema=businessProfileSchema.omit({version:true});
export const newMerchantSchema=z.strictObject({
 profile:profileSchema,
 owner:z.strictObject({name:z.string().trim().min(1).max(100),email:z.string().trim().email().max(254),password:z.string().min(12).max(256)}),
 locationName:z.string().trim().min(1).max(100),
});
export type NewMerchant=z.infer<typeof newMerchantSchema>;
const initialKeys=["homepage","help","privacy","returns-policy","terms"];
const allowedSeedTables=new Set(["_prisma_migrations","InstallationIdentity","BusinessProfile","CmsContent"]);
/** Only a stopped, independently provisioned, freshly migrated tenant may use this. */
export async function initializeNewMerchant(config:ApiConfig,raw:unknown,confirmedTenantId:string){
 const binding=config.installationBinding;
 if(!binding||confirmedTenantId!==binding.tenantId)throw Error("Dedicated tenant identity confirmation required");
 const input=newMerchantSchema.parse(raw);
 if(input.profile.businessName.toLowerCase()==="variety groceries")throw Error("A new merchant must supply its own business name");
 const {email,password}=loginRequestSchema.parse({email:input.owner.email,password:input.owner.password,client:"web"});
 const passwordHash=await hashPassword(password);
 const db=new Database(config);
 try{
  // Validate actual role and immutable marker before entering any write transaction.
  await db.onModuleInit();
  return await db.$transaction(async tx=>{
   const locked=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "BusinessProfile" WHERE id='main' FOR UPDATE`;
   if(locked.length!==1)throw Error("Initial profile is absent");
   const profile=await tx.businessProfile.findUniqueOrThrow({where:{id:"main"}});
   if(profile.version!==1||profile.businessName!=="Variety Groceries"||
      [profile.supportPhone,profile.supportEmail,profile.address,profile.registrationNumber,profile.operatingHours,profile.receiptFooter].some(Boolean))
    throw Error("Tenant profile is not the untouched migration default");
   // Fail closed for any populated operational table, even models introduced
   // by a later migration. Identifiers originate only from PostgreSQL catalog
   // and are quoted by the server; no client identifier enters SQL.
   const tables=await tx.$queryRaw<{name:string;identifier:string}[]>`
    SELECT tablename AS name,quote_ident(schemaname)||'.'||quote_ident(tablename) AS identifier
    FROM pg_tables WHERE schemaname='public' ORDER BY tablename
   `;
   if(!tables.some(t=>t.name==="User")||!tables.some(t=>t.name==="Order"))throw Error("Unexpected installation schema");
   for(const table of tables){
    if(allowedSeedTables.has(table.name))continue;
    const present=await tx.$queryRawUnsafe<{present:boolean}[]>("SELECT EXISTS(SELECT 1 FROM "+table.identifier+" LIMIT 1) AS present");
    if(present.length!==1||present[0].present)throw Error("Tenant contains operational records; initialization refused");
   }
   const cms=await tx.cmsContent.findMany({orderBy:{key:"asc"}});
   if(cms.length!==initialKeys.length||cms.some((row,i)=>row.key!==initialKeys[i]||row.createdAt.getTime()!==row.updatedAt.getTime()||JSON.stringify(row.draft)!==JSON.stringify(row.published)))
    throw Error("CMS defaults are not untouched; initialization refused");
   const user=await tx.user.create({data:{email,name:input.owner.name,passwordHash,role:"admin"}});
   const ids=[...new Set([config.stockLocationId,config.commerce?.locationId??config.stockLocationId])];
   for(const id of ids){
    await tx.location.create({data:{id,name:id===config.stockLocationId?input.locationName:input.locationName+" (commerce)"}});
    await tx.userLocation.create({data:{userId:user.id,locationId:id}});
   }
   await tx.businessProfile.update({where:{id:"main"},data:{...input.profile,version:{increment:1}}});
   const homepage=cmsHomepageContentSchema.parse({badge:"Browse our catalogue",headline:input.profile.businessName,emphasis:"",body:"Explore available products and track your orders.",primaryCtaLabel:"Shop products",primaryCtaHref:"/shop",secondaryCtaLabel:"Track order",secondaryCtaHref:"/track"});
   await tx.cmsContent.update({where:{key:"homepage"},data:{draft:homepage,published:homepage,publishedAt:new Date()}});
   const titles={"help":"Help centre","privacy":"Privacy notice","returns-policy":"Returns and refunds","terms":"Terms of service"} as const;
   for(const [key,title] of Object.entries(titles)){
    // These are explicitly unapproved placeholders, not legal advice or
    // invented merchant terms. Operator must keep the site private.
    const body=cmsContentPagePublishedBodySchema.parse({title,intro:"This merchant's policy is awaiting approval.",sections:[{heading:"Not yet commissioned",body:"Contact the merchant administrator for approved information before using this service."}]});
    await tx.cmsContent.update({where:{key},data:{draft:body,published:body,publishedAt:new Date()}});
   }
   await tx.auditEvent.create({data:{actorId:user.id,requestId:randomUUID(),action:"installation.initialized",entityId:binding.tenantId,details:{locations:ids.length,policyApprovalRequired:true,activation:false}}});
   return {initialized:true,activation:false,policyApprovalRequired:true,locations:ids.length};
  },{isolationLevel:"Serializable",timeout:60000});
 }finally{await db.$disconnect()}
}

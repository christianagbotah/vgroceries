import {before,after,test} from "node:test";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {hashPassword,tokenHash} from "../src/identity/crypto";
const origin="http://localhost:3000",password="Synthetic direct hire test password 2026!";
let app:INestApplication,db:Database,base:string,admin:Record<string,string>,staff:Record<string,string>;
async function req(path:string,method="GET",body?:unknown,headers:Record<string,string>={}){
 const r=await fetch(base+"/api/v1"+path,{method,headers:{...headers,...(body===undefined?{}:{"content-type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,payload:await r.json() as any};
}
before(async()=>{
 assert.equal(new URL(process.env.DATABASE_URL!).pathname,"/variety_foundation_test");
 app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_direct_hire",API_INSECURE_COOKIES:"true",STAFF_MANAGEMENT_ENABLED:"true",COMMERCE_LOCATION_ID:"loc_direct_hire",CHECKOUT_PAYMENT_HOLD_MINUTES:"15",CHECKOUT_OFFLINE_HOLD_MINUTES:"30",GUEST_CHECKOUT_TTL_MINUTES:"60",ORDER_VERIFICATION_ACTIVE_VERSION:"1",ORDER_VERIFICATION_KEYS:JSON.stringify({1:randomBytes(32).toString("hex")})}));
 await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);
 for(const id of ["loc_direct_hire","loc_direct_other"])await db.location.upsert({where:{id},create:{id,name:id,active:true},update:{active:true}});
 const passwordHash=await hashPassword(password);
 for(const [email,role] of [["direct-admin@example.test","admin"],["direct-inventory@example.test","inventory_manager"]] as const){
  await db.user.upsert({where:{email},create:{email,role,name:"Synthetic direct registration test",passwordHash,active:true},update:{passwordHash,active:true,role}});
 }
 async function login(email:string){const r=await req("/auth/sessions","POST",{email,password,client:"native"});assert.equal(r.status,201);return {authorization:"Bearer "+r.payload.data.accessToken};}
 admin=await login("direct-admin@example.test");staff=await login("direct-inventory@example.test");
});
after(async()=>{await app?.close()});
test("direct rider registration is admin-only, branch-bound and creates a single inactive identity",async()=>{
 const path="/admin/recruitment/direct-hires";
 const input={name:"Synthetic Rider",email:"direct-new-rider@example.test",phone:"0249876543",role:"rider",locationId:"loc_direct_hire",identityVerified:true,reviewNote:"Synthetic reviewed hire.",riderKind:"in_house",vehicle:"motorcycle"};
 assert.equal((await req(path,"POST",input)).status,401);
 assert.equal((await req(path,"POST",input,staff)).status,403);
 assert.equal((await req(path,"POST",{...input,identityVerified:false},admin)).status,400);
 assert.equal((await req(path,"POST",{...input,role:"admin"},admin)).status,400);
 assert.equal((await req(path,"POST",{...input,locationId:"loc_direct_other"},admin)).status,409);
 const received=await req(path,"POST",input,admin);
 assert.equal(received.status,201,JSON.stringify(received.payload));
 const data=received.payload.data;
 assert.equal(data.active,false);
 const user=await db.user.findUniqueOrThrow({where:{id:data.userId},include:{riderProfile:true,staffInvitation:true,directStaffHire:true,locations:true}});
 assert.equal(user.role,"rider");assert.equal(user.active,false);
 assert.equal(user.riderProfile?.availabilityState,"offline");
 assert.equal(user.directStaffHire?.locationId,"loc_direct_hire");
 assert.equal(user.staffInvitation?.tokenHash,tokenHash(data.code));
 assert.equal(user.locations.length,1);
 assert.equal(await db.recruitmentApplication.count({where:{hiredUserId:user.id}}),0);
 assert.equal((await req(path,"POST",input,admin)).status,409);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:data.code,password},{origin})).status,201);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:data.code,password},{origin})).status,400);
 assert.equal((await db.user.findUniqueOrThrow({where:{id:user.id}})).active,true);
 assert.equal((await db.riderProfile.findUniqueOrThrow({where:{userId:user.id}})).availabilityState,"offline");
});

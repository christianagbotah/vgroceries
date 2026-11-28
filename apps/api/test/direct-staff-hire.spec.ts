import {before,after,test} from "node:test";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {RecruitmentService} from "../src/staff-management/recruitment.service";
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
 app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_direct_hire",API_INSECURE_COOKIES:"true",STAFF_MANAGEMENT_ENABLED:"true",RECRUITMENT_PUBLIC_INTAKE_ENABLED:"true",COMMERCE_LOCATION_ID:"loc_direct_hire",CHECKOUT_PAYMENT_HOLD_MINUTES:"15",CHECKOUT_OFFLINE_HOLD_MINUTES:"30",GUEST_CHECKOUT_TTL_MINUTES:"60",ORDER_VERIFICATION_ACTIVE_VERSION:"1",ORDER_VERIFICATION_KEYS:JSON.stringify({1:randomBytes(32).toString("hex")})}));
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
test("public recruitment is independently default-off and rejects intake before database access",async()=>{
 const config=readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_direct_hire",STAFF_MANAGEMENT_ENABLED:"true"});
 assert.equal(config.staffManagementEnabled,true);
 assert.equal(config.recruitmentPublicIntakeEnabled,false);
 assert.throws(()=>readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_direct_hire",RECRUITMENT_PUBLIC_INTAKE_ENABLED:"yes"}),/RECRUITMENT_PUBLIC_INTAKE_ENABLED/);
 const denied=new RecruitmentService({} as Database,config);
 assert.deepEqual(await denied.publicVacancies(),[]);
 await assert.rejects(()=>denied.apply("synthetic-disabled",{name:"Synthetic Applicant",email:"disabled@example.test",phone:"0248765432",locality:"Accra",experience:"Synthetic candidate experience",consent:true},"127.0.0.1"),/Applications are not open/);
});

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
 const directory="/admin/recruitment/invitations",action=directory+"/"+user.id+"/actions";
 assert.equal((await req(directory)).status,401);
 assert.equal((await req(directory,"GET",undefined,staff)).status,403);
 const first=(await req(directory,"GET",undefined,admin)).payload.data.invitations.find((i:{userId:string})=>i.userId===user.id);
 assert.ok(first);assert.equal(first.status,"pending");assert.equal(JSON.stringify(first).includes(data.code),false);
 assert.equal((await req(action,"POST",{action:"revoke",revision:first.revision},staff)).status,403);
 const revoked=await req(action,"POST",{action:"revoke",revision:first.revision},admin);
 assert.equal(revoked.status,201,JSON.stringify(revoked.payload));
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:data.code,password},{origin})).status,400);
 assert.equal((await req(action,"POST",{action:"reissue",revision:first.revision},admin)).status,409);
 const revision=revoked.payload.data.revision;
 const attempts=await Promise.all([req(action,"POST",{action:"reissue",revision},admin),req(action,"POST",{action:"reissue",revision},admin)]);
 assert.deepEqual(attempts.map(r=>r.status).sort(),[201,409]);
 const replacement=attempts.find(r=>r.status===201)!.payload.data;
 assert.notEqual(replacement.code,data.code);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:replacement.code,password},{origin})).status,201);
 assert.equal((await req(action,"POST",{action:"reissue",revision:replacement.revision},admin)).status,409);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:data.code,password},{origin})).status,400);
 assert.equal((await db.user.findUniqueOrThrow({where:{id:user.id}})).active,true);
 assert.equal((await db.riderProfile.findUniqueOrThrow({where:{userId:user.id}})).availabilityState,"offline");
});

test("public recruitment remains separate until authorized post-interview conversion",async()=>{
 const vacancy={title:"Synthetic cashier vacancy",role:"cashier",locationId:"loc_direct_hire",description:"Synthetic retail job for recruitment acceptance.",requirements:"Synthetic experience and qualifications.",employmentType:"full_time",closingAt:new Date(Date.now()+86400_000).toISOString(),status:"draft"};
 const create=await req("/admin/recruitment/vacancies","POST",vacancy,admin);
 assert.equal(create.status,201,JSON.stringify(create.payload));
 const id=create.payload.data.id as string;
 const candidate={name:"Synthetic Online Candidate",email:"online-recruitment@example.test",phone:"0248765432",locality:"Accra",experience:"Synthetic previous retail experience.",consent:true};
 const submit="/careers/"+id+"/apply",vacancyPath="/admin/recruitment/vacancies/"+id;
 const publicList=async()=> (await req("/careers")).payload.data as Array<{id:string}>;
 assert.equal((await publicList()).some(v=>v.id===id),false);
 assert.equal((await req(submit,"POST",candidate,{origin})).status,404);
 const published=await req(vacancyPath,"PUT",{...vacancy,status:"open",version:1},admin);
 assert.equal(published.status,200,JSON.stringify(published.payload));
 assert.ok((await publicList()).some(v=>v.id===id));
 assert.equal((await req(submit,"POST",candidate)).status,403);
 assert.equal((await req(submit,"POST",{...candidate,role:"admin"},{origin})).status,400);
 assert.equal((await req(submit,"POST",candidate,{origin})).status,201);
 assert.equal((await req(submit,"POST",candidate,{origin})).status,201);
 assert.equal(await db.recruitmentApplication.count({where:{vacancyId:id}}),1);
 assert.equal(await db.user.count({where:{email:candidate.email}}),0);
 assert.equal((await req(vacancyPath+"/applications")).status,401);
 assert.equal((await req(vacancyPath+"/applications","GET",undefined,staff)).status,403);
 assert.equal((await req(vacancyPath,"PUT",{...vacancy,status:"open",role:"rider",version:2},admin)).status,409);
 const list=await req(vacancyPath+"/applications","GET",undefined,admin);
 assert.equal(list.status,200);
 const row=list.payload.data.applications[0];
 const path="/admin/recruitment/applications/"+row.id;
 assert.equal((await req(path+"/hire","POST",{version:1,identityVerified:true},admin)).status,409);
 assert.equal((await req(path+"/review","POST",{version:1,status:"approved",note:"Synthetic invalid transition",interviewAt:null},admin)).status,409);
 const shortlisted=await req(path+"/review","POST",{version:1,status:"shortlisted",note:"Synthetic shortlist",interviewAt:null},admin);
 assert.equal(shortlisted.status,201,JSON.stringify(shortlisted.payload));
 const schedule=await req(path+"/review","POST",{version:2,status:"interview",note:"Synthetic interview",interviewAt:new Date(Date.now()+3600_000).toISOString()},admin);
 assert.equal(schedule.status,201,JSON.stringify(schedule.payload));
 assert.equal((await req(path+"/review","POST",{version:3,status:"approved",note:"Synthetic early approval",interviewAt:null},admin)).status,409);
 // Simulate elapsed time only on the disposable CI candidate fixture.
 await db.recruitmentApplication.update({where:{id:row.id},data:{interviewAt:new Date(Date.now()-3600_000)}});
 assert.equal((await req(path+"/review","POST",{version:3,status:"approved",note:"Synthetic elapsed interview without confirmation",interviewAt:null},admin)).status,400);
 assert.equal((await req(path+"/review","POST",{version:3,status:"approved",note:"Synthetic interview not completed",interviewAt:null,interviewCompleted:false},admin)).status,400);
 const approved=await req(path+"/review","POST",{version:3,status:"approved",note:"Synthetic completed interview",interviewAt:null,interviewCompleted:true},admin);
 assert.equal(approved.status,201,JSON.stringify(approved.payload));
 const approvalAudit=await db.auditEvent.findFirstOrThrow({where:{entityId:row.id,action:"recruitment.approved"}});
 assert.equal((approvalAudit.details as {interviewCompleted?:boolean}).interviewCompleted,true);
 assert.equal((await req(path+"/hire","POST",{version:4},admin)).status,400);
 assert.equal((await req(path+"/hire","POST",{version:4,identityVerified:true},staff)).status,403);
 const results=await Promise.all([req(path+"/hire","POST",{version:4,identityVerified:true},admin),req(path+"/hire","POST",{version:4,identityVerified:true},admin)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
 const invite=results.find(r=>r.status===201)!.payload.data;
 const user=await db.user.findUniqueOrThrow({where:{id:invite.userId},include:{locations:true,staffInvitation:true}});
 assert.equal(user.name,candidate.name);assert.equal(user.email,candidate.email);
 assert.equal(user.role,"cashier");assert.equal(user.active,false);
 assert.equal(user.locations[0].locationId,"loc_direct_hire");
 assert.equal(user.staffInvitation?.tokenHash,tokenHash(invite.code));
 assert.equal(await db.user.count({where:{email:candidate.email}}),1);
 const updated=await req(vacancyPath+"/applications","GET",undefined,admin);
 assert.equal(updated.payload.data.applications[0].status,"converted");
 assert.deepEqual(updated.payload.data.history.map((e:{status:string})=>e.status).sort(),["approved","converted","interview","shortlisted"]);
 assert.equal(JSON.stringify(updated.payload).includes(invite.code),false);
 assert.equal(JSON.stringify(await publicList()).includes(candidate.email),false);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:invite.code,password},{origin})).status,201);
 assert.equal((await req("/auth/staff-invitations/accept","POST",{code:invite.code,password},{origin})).status,400);
 assert.equal((await db.user.findUniqueOrThrow({where:{id:user.id}})).active,true);
});

test("production recruitment OpenAPI describes only the intended public and administrator operations",async()=>{
 const result=await req("/openapi.json");
 const paths=result.payload.paths;
 const keys=Object.keys(paths).filter(p=>p.startsWith("/api/v1/careers")||p.startsWith("/api/v1/admin/recruitment")).sort();
 assert.deepEqual(keys,["/api/v1/admin/recruitment","/api/v1/admin/recruitment/applications/{id}/hire","/api/v1/admin/recruitment/applications/{id}/review","/api/v1/admin/recruitment/direct-hires","/api/v1/admin/recruitment/invitations","/api/v1/admin/recruitment/invitations/{id}/actions","/api/v1/admin/recruitment/vacancies","/api/v1/admin/recruitment/vacancies/{id}","/api/v1/admin/recruitment/vacancies/{id}/applications","/api/v1/careers","/api/v1/careers/{id}/apply"]);
 for(const path of keys){
  const operation=Object.values(paths[path])[0] as {security:unknown;responses:Record<string,unknown>};
  assert.deepEqual(operation.security,path.startsWith("/api/v1/admin/")?[{cookieAuth:[]},{bearerAuth:[]}]:[]);
  assert.ok(operation.responses["403"]);
 }
 assert.equal(JSON.stringify(result.payload.components.schemas.RecruitmentApplicationsEnvelope).includes("tokenHash"),false);
 assert.ok(result.payload.components.schemas.RecruitmentHireInput.required.includes("identityVerified"));
 assert.deepEqual(result.payload.components.schemas.RecruitmentReviewInput.properties.interviewCompleted.enum,[true]);
});

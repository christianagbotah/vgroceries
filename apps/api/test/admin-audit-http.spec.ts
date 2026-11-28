import {after,before,test} from "node:test";
import assert from "node:assert/strict";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {hashPassword} from "../src/identity/crypto";
let app:INestApplication,db:Database,base:string,admin:Record<string,string>,customer:Record<string,string>;
const origin="http://localhost:3000",password="Synthetic audit acceptance password 2026!";
async function request(path:string,headers:Record<string,string>={}){
 const r=await fetch(base+"/api/v1"+path,{headers});return {status:r.status,cache:r.headers.get("cache-control"),body:await r.json() as any};
}
before(async()=>{
 assert.equal(new URL(process.env.DATABASE_URL!).pathname,"/variety_foundation_test");
 app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true"}));
 await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);
 const passwordHash=await hashPassword(password);
 for(const [id,role] of [["audit-test-admin","admin"],["audit-test-customer","customer"]] as const)
  await db.user.upsert({where:{id},create:{id,email:id+"@example.test",name:id,role,passwordHash,active:true},update:{passwordHash,active:true,role}});
 async function login(id:string){const r=await fetch(base+"/api/v1/auth/sessions",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({email:id+"@example.test",password,client:"native"})});assert.equal(r.status,201);return {authorization:"Bearer "+(await r.json()).data.accessToken};}
 admin=await login("audit-test-admin");customer=await login("audit-test-customer");
 await db.auditEvent.createMany({data:Array.from({length:51},(_,i)=>({id:"audit-synthetic-"+String(i).padStart(2,"0"),actorId:"audit-test-admin",entityId:"audit-test-entity",requestId:"audit-synthetic-request",action:"synthetic.audit.acceptance",details:{secret:"SYNTHETIC-PRIVATE-DATA",phone:"synthetic-phone"},createdAt:new Date("2026-01-01T00:00:00.000Z")}))});
});
after(async()=>{await app?.close()});
test("audit history requires administrator authority, bounded pages and minimal projection",async()=>{
 const path="/admin/audit?q=synthetic.audit.acceptance";
 assert.equal((await request(path)).status,401);
 assert.equal((await request(path,customer)).status,403);
 assert.equal((await request(path+"&page=0",admin)).status,400);
 assert.equal((await request(path+"&page=1001",admin)).status,400);
 assert.equal((await request(path+"&unexpected=true",admin)).status,400);
 const first=await request(path,admin);assert.equal(first.status,200,JSON.stringify(first.body));
 assert.ok(first.cache?.includes("no-store"));
 assert.equal(first.body.data.rows.length,50);assert.equal(first.body.data.hasNext,true);
 assert.deepEqual(Object.keys(first.body.data.rows[0]).sort(),["action","actorId","atLabel","entityId","id"]);
 assert.equal(JSON.stringify(first.body).includes("SYNTHETIC-PRIVATE-DATA"),false);
 const second=await request(path+"&page=2",admin);assert.equal(second.body.data.rows.length,1);assert.equal(second.body.data.hasNext,false);
 assert.equal(new Set([...first.body.data.rows,...second.body.data.rows].map(r=>r.id)).size,51);
 const missing=await request("/admin/audit?q=synthetic-no-such-audit",admin);assert.deepEqual(missing.body.data.rows,[]);
});

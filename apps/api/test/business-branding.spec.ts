import {test} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {seedCommerceFixtures,commerceTestPassword} from "./commerce-fixtures";
import {normalizeBusinessLogo} from "../src/admin-configuration/business-branding";

test("logo upload is normalized, versioned, administrator-only and reflected in public identity",async()=>{
 if(!new URL(process.env.DATABASE_URL!).pathname.endsWith("variety_foundation_test"))throw Error("Isolated test database required.");
 const app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:"http://localhost:3000",API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true"}));
 await app.listen(0,"127.0.0.1");
 const root=(await app.getUrl())+"/api/v1",db=app.get(Database);
 const origin="http://localhost:3000";
 try{
  await seedCommerceFixtures(db);
  await db.businessBranding.deleteMany();
  await db.businessProfile.upsert({where:{id:"main"},create:{id:"main",businessName:"Example tenant",supportPhone:"",supportEmail:"",address:"",registrationNumber:"private-fixture",operatingHours:"",receiptFooter:""},update:{businessName:"Example tenant",registrationNumber:"private-fixture"}});
  async function login(email:string){
   const response=await fetch(root+"/auth/sessions",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email,password:commerceTestPassword,client:"web"})});
   assert.equal(response.status,201);
   const result=await response.json();
   return {origin,cookie:response.headers.get("set-cookie")!.split(";")[0],"x-csrf-token":result.data.csrfToken as string};
  }
  const owner=await login("admin-commerce@example.test"),customer=await login("customer-a@example.test");
  const png=await sharp({create:{width:800,height:300,channels:4,background:"#335577"}}).png().toBuffer();
  async function upload(bytes:Buffer,version:number,headers:Record<string,string>){
   const form=new FormData();form.append("file",new Blob([new Uint8Array(bytes)],{type:"image/png"}),"logo.png");form.append("version",String(version));
   const response=await fetch(root+"/admin/settings/branding/logo",{method:"POST",headers,body:form});
   return {status:response.status,body:await response.json()};
  }
  const identity=async()=>(await (await fetch(root+"/content/business-identity")).json()).data;
  assert.deepEqual(await identity(),{businessName:"Example tenant"});
  assert.equal((await upload(png,0,{})).status,401);
  assert.equal((await upload(png,0,customer)).status,403);
  assert.equal((await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),0,owner)).status,400);
  assert.equal(await db.businessBranding.count(),0);
  const created=await upload(png,0,owner);assert.equal(created.status,200,JSON.stringify(created.body));
  const logo=created.body.data.logoDataUrl;
  assert.equal(created.body.data.version,1);assert.match(logo,/^data:image\/webp;base64,/);
  const output=await sharp(Buffer.from(logo.split(",")[1],"base64")).metadata();
  assert.equal(output.format,"webp");assert.ok(output.width!<=640&&output.height!<=256);
  assert.deepEqual(await identity(),{businessName:"Example tenant",logoDataUrl:logo});
  assert.equal((await upload(png,0,owner)).status,409);
  const noCsrf=await upload(png,1,{origin,cookie:owner.cookie});assert.equal(noCsrf.status,403);
  const palette=async(value:unknown,version:number,headers:Record<string,string>=owner)=>fetch(root+"/admin/settings/branding/palette",{method:"POST",headers:{...headers,"content-type":"application/json"},body:JSON.stringify({version,palette:value})});
  assert.equal((await palette("ocean",1,customer)).status,403);
  assert.equal((await palette("url(https://invalid.example)",1)).status,400);
  const changed=await palette("ocean",1);assert.equal(changed.status,200);
  assert.deepEqual((await changed.json()).data,{version:2,logoDataUrl:logo,palette:"ocean"});
  assert.deepEqual(await identity(),{businessName:"Example tenant",logoDataUrl:logo,palette:"ocean"});
  assert.equal((await palette("plum",1)).status,409);
  assert.equal((await upload(png,1,owner)).status,409);
  const remove=await fetch(root+"/admin/settings/branding/logo/remove",{method:"POST",headers:{...owner,"content-type":"application/json"},body:JSON.stringify({version:2})});
  assert.equal(remove.status,200);
  assert.deepEqual((await remove.json()).data,{version:3,logoDataUrl:null,palette:"ocean"});
  assert.deepEqual(await identity(),{businessName:"Example tenant",palette:"ocean"});
  const reset=await palette(null,3);assert.equal(reset.status,200);
  assert.deepEqual((await reset.json()).data,{version:4,logoDataUrl:null});
  assert.deepEqual(await identity(),{businessName:"Example tenant"});
  assert.equal(await db.auditEvent.count({where:{action:"business_branding.palette_updated"}}),2);
  assert.equal(await db.auditEvent.count({where:{action:{in:["business_branding.logo_updated","business_branding.logo_removed"]}}}),2);
  await assert.rejects(()=>normalizeBusinessLogo(Buffer.alloc(2*1024*1024+1)));
 }finally{
  await db.businessBranding.deleteMany();
  await db.businessProfile.updateMany({where:{id:"main"},data:{businessName:"Variety Groceries",registrationNumber:""}});
  await app.close();
 }
});

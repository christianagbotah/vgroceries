import {assertCommercialAdmission} from "../src/commercial-admission";
import {CashierTillsService} from "../src/cashier-tills/cashier-tills.service";
import {loadMessageBrand} from "../src/notifications/message-brand";
import assert from "node:assert/strict";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {initializeNewMerchant} from "../src/initialize-new-merchant";
function config(suffix:"a"|"b"){
 const slug="fixture-"+suffix,db="icommerceplux_fixture_"+suffix,hostname=slug+"-commerce.lightworldtech.com";
 return readConfig({
  DATABASE_URL:"postgresql://"+db+"_app:synthetic-ci-only@127.0.0.1:5432/"+db,
  WEB_ORIGINS:"https://"+hostname,API_STOCK_LOCATION_ID:"loc_accra",PORT:suffix==="a"?"21001":"21002",
  ICOMMERCEPLUX_TENANT_ID:suffix==="a"?"12345678-1234-4234-8234-123456789abc":"23456789-1234-4234-8234-123456789abc",
  ICOMMERCEPLUX_TENANT_SLUG:slug,ICOMMERCEPLUX_TENANT_HOSTNAME:hostname,
 });
}
async function main(){
 if(process.env.GITHUB_ACTIONS!=="true"||process.env.ICOMMERCEPLUX_ISOLATION_FIXTURE!=="1"||
    process.env.DATABASE_URL!=="postgresql://postgres:synthetic-ci-only@127.0.0.1:5432/postgres")
  throw Error("Refusing non-CI tenant isolation fixture");
 const aConfig=config("a"),bConfig=config("b");
 const a=new Database(aConfig),b=new Database(bConfig);
 try{
  const input=(name:string)=>({profile:{businessName:name,supportPhone:"",supportEmail:"",address:"",registrationNumber:"",operatingHours:"",receiptFooter:""},owner:{name:"Synthetic owner",email:"fixture-owner@example.test",password:"Synthetic-fixture-password-2026"},locationName:"Main location"});
  await assert.rejects(()=>initializeNewMerchant(aConfig,input("fixture-a"),bConfig.installationBinding!.tenantId),/identity confirmation required/);
  for(const [cfg,name] of [[aConfig,"fixture-a"],[bConfig,"fixture-b"]] as const){
   const created=await initializeNewMerchant(cfg,input(name),cfg.installationBinding!.tenantId);
   assert.deepEqual(created,{initialized:true,activation:false,policyApprovalRequired:true,locations:1});
   await assert.rejects(()=>initializeNewMerchant(cfg,input(name),cfg.installationBinding!.tenantId),/untouched migration default/);
  }
  await Promise.all([a.onModuleInit(),b.onModuleInit()]);
  assert.equal(await a.user.count(),1);assert.equal(await b.user.count(),1);
  assert.equal(await a.product.count(),0);assert.equal(await b.product.count(),0);
  const aCms=await a.cmsContent.findMany();assert.ok(!JSON.stringify(aCms).includes("Variety Groceries"));
  const workerEnv=(cfg:ReturnType<typeof config>)=>({
   DATABASE_URL:cfg.databaseUrl,WEB_ORIGINS:cfg.webOrigins.join(","),PORT:String(cfg.port),
   ICOMMERCEPLUX_TENANT_ID:cfg.installationBinding!.tenantId,
   ICOMMERCEPLUX_TENANT_SLUG:cfg.installationBinding!.slug,
   ICOMMERCEPLUX_TENANT_HOSTNAME:cfg.installationBinding!.hostname,
  });
  assert.deepEqual(await a.$transaction(tx=>loadMessageBrand(tx,workerEnv(aConfig))),{businessName:"fixture-a",origin:"https://fixture-a-commerce.lightworldtech.com",legacy:false});
  assert.deepEqual(await b.$transaction(tx=>loadMessageBrand(tx,workerEnv(bConfig))),{businessName:"fixture-b",origin:"https://fixture-b-commerce.lightworldtech.com",legacy:false});
  await assert.rejects(()=>a.$transaction(tx=>loadMessageBrand(tx,workerEnv(bConfig))),/database binding mismatch/);
  await assert.rejects(()=>a.$transaction(tx=>loadMessageBrand(tx,{})),/worker identity required/);
  assert.equal(await a.location.count(),1);
  assert.equal(await a.auditEvent.count({where:{action:"installation.initialized"}}),1);
  assert.equal((await a.businessProfile.findUniqueOrThrow({where:{id:"main"}})).businessName,"fixture-a");
  assert.equal((await b.businessProfile.findUniqueOrThrow({where:{id:"main"}})).businessName,"fixture-b");
  await a.businessProfile.update({where:{id:"main"},data:{businessName:"Fixture A updated"}});
  assert.equal((await a.businessProfile.findUniqueOrThrow({where:{id:"main"}})).businessName,"Fixture A updated");
  assert.equal((await b.businessProfile.findUniqueOrThrow({where:{id:"main"}})).businessName,"fixture-b");
  await assert.rejects(()=>a.installationIdentity.update({where:{id:"main"},data:{tenantId:bConfig.installationBinding!.tenantId}}));
  const wrong=new Database({...aConfig,installationBinding:{...aConfig.installationBinding!,tenantId:bConfig.installationBinding!.tenantId}});
  await assert.rejects(()=>wrong.onModuleInit(),/database binding mismatch/);
  const unbound=new Database({...aConfig,installationBinding:null});
  await assert.rejects(()=>unbound.onModuleInit(),/identity configuration required/);
  await assertCommercialAdmission(aConfig,"storefront");
  await assert.rejects(()=>assertCommercialAdmission(bConfig,"storefront"),/active company subscription/);
  const aTills=new CashierTillsService(a,{...aConfig,posTillFoundationEnabled:true});
  const bTills=new CashierTillsService(b,{...bConfig,posTillFoundationEnabled:true});
  const aOwner=await a.user.findFirstOrThrow({where:{role:"admin"}});
  const bOwner=await b.user.findFirstOrThrow({where:{role:"admin"}});
  const till={locationId:"loc_accra",tillCode:"FIXTURE-01",openingFloatMinor:1000};
  const opened=await aTills.open(aOwner.id,"licence-fixture-open","licence-fixture-request",till);
  assert.equal(opened.status,"open");
  assert.equal((await aTills.open(aOwner.id,"licence-fixture-open","licence-fixture-replay",till)).id,opened.id);
  await assert.rejects(()=>bTills.open(bOwner.id,"licence-fixture-open","licence-fixture-request",till),/active company subscription/);
  assert.equal(await a.cashierTillSession.count(),1);
  assert.equal(await b.cashierTillSession.count(),0);
  console.log("TENANT_LICENCE_ADMISSION_PASS: actual root-owned signed bundle, tenant A accepted, foreign bundle B denied, replay remains idempotent.");
  console.log("TWO_DATABASE_ISOLATION_PASS: independent database ACLs, actual runtime role/binding, immutable marker and independent business state.");
 }finally{await Promise.all([a.$disconnect(),b.$disconnect()]);}
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Tenant isolation fixture failed.");process.exitCode=1;});

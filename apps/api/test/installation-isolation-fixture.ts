import assert from "node:assert/strict";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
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
  await Promise.all([a.onModuleInit(),b.onModuleInit()]);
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
  console.log("TWO_DATABASE_ISOLATION_PASS: independent database ACLs, actual runtime role/binding, immutable marker and independent business state.");
 }finally{await Promise.all([a.$disconnect(),b.$disconnect()]);}
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Tenant isolation fixture failed.");process.exitCode=1;});

import { branchMarketDraftCreateSchema,branchMarketDraftUpdateSchema,deriveBranchDraft } from "@variety/contracts";
import { AdminConfigurationController } from "../src/admin-configuration/admin-configuration.controller";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv } from "node:crypto";
import { businessProfileSchema, deliveryPartnerSchema, parseCredentialDraft } from "../src/admin-configuration/admin-configuration.schemas";
import { encryptCredentialDraft } from "../src/admin-configuration/integration-vault";

const business={version:1,businessName:"Example Groceries",supportPhone:"+233241111111",supportEmail:"support@example.test",address:"Accra",registrationNumber:"",operatingHours:"Mon-Sat 8-18",receiptFooter:"Thank you"};
test("business profile only accepts identity and contact fields",()=>{
 assert.equal(businessProfileSchema.safeParse(business).success,true);
 for(const extra of [{currency:"USD"},{codEnabled:true},{actor:"admin"},{version:0},{supportEmail:"bad"},{businessName:" "}])
  assert.equal(businessProfileSchema.safeParse({...business,...extra}).success,false);
});
test("manual partner directory cannot claim verified integration",()=>{
 const partner={name:"Example courier",contactPhone:"",contactEmail:"",coverage:"Accra",notes:"Manual dispatch",active:true};
 assert.equal(deliveryPartnerSchema.safeParse(partner).success,true);
 assert.equal(deliveryPartnerSchema.safeParse({...partner,apiConnected:true}).success,false);
 assert.equal(deliveryPartnerSchema.safeParse({...partner,endpoint:"https://example.test"}).success,false);
});
test("credential drafts use provider-specific strict fields",()=>{
 const credentials={clientId:"test-client",clientSecret:"synthetic-secret",senderId:"Example"};
 assert.ok(parseCredentialDraft("hubtel-sms",{version:0,credentials}));
 assert.equal(parseCredentialDraft("hubtel-sms",{version:0,credentials:{...credentials,endpoint:"https://example.test"}}),null);
 assert.equal(parseCredentialDraft("hubtel-sms",{version:0,credentials:{...credentials,senderId:""}}),null);
 assert.equal(parseCredentialDraft("hubtel-sms",{version:0,credentials,activate:true}),null);
 assert.equal(parseCredentialDraft("paystack-payment",{version:0,credentials}),null);
});
test("vault uses randomized authenticated encryption bound to record and revision",()=>{
 const key="12".repeat(32), value={secretKey:"synthetic-fixture-only"}, id="paystack-payment";
 const a=encryptCredentialDraft(id,1,value,key), b=encryptCredentialDraft(id,1,value,key);
 assert.notEqual(a,b);assert.ok(!a.includes(value.secretKey));
 const decrypt=(record:string,revision:number)=>{
  const [,iv,data,tag]=a.split(".");
  const cipher=createDecipheriv("aes-256-gcm",Buffer.from(key,"hex"),Buffer.from(iv,"base64url"));
  cipher.setAAD(Buffer.from(JSON.stringify(["integration-draft-v1",record,revision])));
  cipher.setAuthTag(Buffer.from(tag,"base64url"));
  return JSON.parse(Buffer.concat([cipher.update(Buffer.from(data,"base64url")),cipher.final()]).toString("utf8"));
 };
 assert.deepEqual(decrypt(id,1),value);
 assert.throws(()=>decrypt(id,2));assert.throws(()=>decrypt("hubtel-sms",1));
 assert.throws(()=>encryptCredentialDraft(id,1,value,"invalid"));
});

test("branch market drafts derive country currency and reject live activation or incompatible providers",()=>{
 const nigeria={code:" lag-01 ",name:"Lagos branch",kind:"branch" as const,country:"NG" as const,primaryProvider:"paystack" as const,fallbackProvider:"flutterwave" as const};
 assert.deepEqual(deriveBranchDraft(nigeria),{...nigeria,code:"LAG-01",currency:"NGN",timezone:"Africa/Lagos"});
 assert.equal(deriveBranchDraft({...nigeria,country:"TG",primaryProvider:"paygate_global",fallbackProvider:null}).currency,"XOF");
 for(const extra of [{currency:"GHS"},{timezone:"Africa/Accra"},{activationSupported:true},{active:true},{credentials:{secretKey:"fake"}},{primaryProvider:"hubtel"},{fallbackProvider:"paystack"},{primaryProvider:null},{country:"US"}])
   assert.equal(branchMarketDraftCreateSchema.safeParse({...nigeria,...extra}).success,false);
 assert.equal(branchMarketDraftUpdateSchema.safeParse({...nigeria,version:1}).success,true);
 assert.equal(branchMarketDraftUpdateSchema.safeParse({...nigeria,version:0}).success,false);
});
test("branch draft endpoints reject nonadministrators before touching the database",async()=>{
 const controller=new AdminConfigurationController({} as any,{} as any);
 const req={actor:{role:"cashier",id:"test"}} as any;
 for(const action of [()=>controller.branchMarkets(req),()=>controller.createBranchMarket(req,{}),()=>controller.updateBranchMarket(req,"fake",{})])
   await assert.rejects(action,(error:any)=>error.getStatus()===403);
});


test("branch merchant credentials are strictly scoped to selected provider and market revision",async()=>{
 const {branchMerchantDraftSchema,branchMerchantAllowed,branchMerchantVaultIdentity}=await import("@variety/contracts");
 const branch={id:"branch-a",version:3,country:"NG",currency:"NGN",primaryProvider:"paystack",fallbackProvider:"flutterwave"};
 assert.equal(branchMerchantAllowed(branch,"paystack"),true);
 assert.equal(branchMerchantAllowed(branch,"hubtel"),false);
 assert.equal(branchMerchantAllowed({...branch,currency:"GHS"},"paystack"),false);
 const input={provider:"paystack",version:0,branchVersion:3,credentials:{secretKey:"synthetic-key"}};
 assert.equal(branchMerchantDraftSchema.safeParse(input).success,true);
 for(const change of [{activate:true},{branchVersion:0},{credentials:{secretKey:"synthetic",endpoint:"https://invalid.example"}}])
   assert.equal(branchMerchantDraftSchema.safeParse({...input,...change}).success,false);
 const key="12".repeat(32);
 const identity=branchMerchantVaultIdentity(branch,"paystack");
 const encrypted=encryptCredentialDraft(identity,1,input.credentials,key);
 const decrypt=(id:string)=>{
  const [,iv,data,tag]=encrypted.split(".");
  const cipher=createDecipheriv("aes-256-gcm",Buffer.from(key,"hex"),Buffer.from(iv,"base64url"));
  cipher.setAAD(Buffer.from(JSON.stringify(["integration-draft-v1",id,1])));
  cipher.setAuthTag(Buffer.from(tag,"base64url"));
  return JSON.parse(Buffer.concat([cipher.update(Buffer.from(data,"base64url")),cipher.final()]).toString("utf8"));
 };
 assert.deepEqual(decrypt(identity),input.credentials);
 for(const candidate of [{...branch,id:"branch-b"},{...branch,version:4},{...branch,country:"GH",currency:"GHS"}]) assert.throws(()=>decrypt(branchMerchantVaultIdentity(candidate,"paystack")));
 assert.throws(()=>decrypt(branchMerchantVaultIdentity(branch,"flutterwave")));
});
test("branch merchant routes reject non-admin callers before accessing DB or vault",async()=>{
 const controller=new AdminConfigurationController({} as any,{} as any);
 const req={actor:{role:"cashier",id:"test"}} as any;
 await assert.rejects(()=>controller.branchMerchants(req,"test"),(e:any)=>e.getStatus()===403);
 await assert.rejects(()=>controller.saveBranchMerchant(req,"test",{}),(e:any)=>e.getStatus()===403);
});

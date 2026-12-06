import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {verifyCommerceEntitlement} from "../src/commerce-entitlement";
import {assertCommercialAdmission,readOperatorEntitlement} from "../src/commercial-admission";
import type {InstallationBinding} from "../src/installation-binding";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const now=1796229000;
const binding:InstallationBinding={tenantId:"12345678-1234-4234-8234-123456789abc",slug:"adom",hostname:"adom-commerce.lightworldtech.com",database:"icommerceplux_adom",runtimeRole:"icommerceplux_adom_app"};
const {publicKey,privateKey}=generateKeyPairSync("ed25519");
const pub=publicKey.export({format:"pem",type:"spki"}).toString();
const p={version:1,purpose:"lightworld_subscription_v1",product:"icommerceplux",tenant:binding.tenantId,slug:binding.slug,hostname:binding.hostname,package:"basic",modules:["storefront","pos"],users:10,branches:2,revision:4,state:"paid",issuedAt:now-60,expiresAt:now+3600,paidUntil:now+86400,graceUntil:now+172800};
const bundle=(claims:unknown=p)=>{
 const raw=Buffer.from(typeof claims==="string"?claims:JSON.stringify(claims));
 return {minimumRevision:4,revoked:false,publicKey:pub,envelope:{payload:raw.toString("base64url"),signature:sign(null,raw,privateKey).toString("base64url")}};
};
test("central canonical entitlement verifies only for its exact product, tenant and hostname",()=>{
 const claims=verifyCommerceEntitlement(bundle(),binding,now);
 assert.deepEqual(claims?.modules,["storefront","pos"]);
 assert.equal(claims?.users,10);assert.equal(claims?.branches,2);
 for(const patch of [{tenant:"23456789-1234-4234-8234-123456789abc"},{product:"isusupro"},{hostname:"other-commerce.lightworldtech.com"},{slug:"other"},{revision:3},{modules:["pos","pos"]},{users:0},{branches:0},{expiresAt:now},{issuedAt:now+1},{expiresAt:now+90000},{state:"trial"},{graceUntil:p.paidUntil+604801}]){
  assert.equal(verifyCommerceEntitlement(bundle({...p,...patch}),binding,now),null);
 }
 assert.equal(verifyCommerceEntitlement({...bundle(),revoked:true},binding,now),null);
 assert.equal(verifyCommerceEntitlement({...bundle(),minimumRevision:5},binding,now),null);
 assert.equal(verifyCommerceEntitlement(bundle(),{...binding,tenantId:"23456789-1234-4234-8234-123456789abc"},now),null);
 assert.equal(verifyCommerceEntitlement({...bundle(),publicKey:generateKeyPairSync("ed25519").publicKey.export({format:"pem",type:"spki"}).toString()},binding,now),null);
 assert.equal(verifyCommerceEntitlement(bundle(JSON.stringify(p).replace('"users":10','"users":99,"users":10')),binding,now),null);
 const bad=bundle();bad.envelope.payload=bundle({...p,users:999}).envelope.payload;
 assert.equal(verifyCommerceEntitlement(bad,binding,now),null);
});
test("valid trial and limited grace are distinct, expired grace fails",()=>{
 assert.equal(verifyCommerceEntitlement(bundle({...p,state:"trial",graceUntil:p.paidUntil}),binding,now)?.state,"trial");
 assert.equal(verifyCommerceEntitlement(bundle({...p,state:"grace",paidUntil:now-1,graceUntil:now+3600}),binding,now)?.state,"grace");
 assert.equal(verifyCommerceEntitlement(bundle({...p,state:"grace",paidUntil:now-100,graceUntil:now}),binding,now),null);
 assert.deepEqual(verifyCommerceEntitlement(bundle({...p,modules:["storefront"]}),binding,now)?.modules,["storefront"]);
});
test("legacy admission is unchanged, missing dedicated operator state denies new operations",async()=>{
 await assertCommercialAdmission({installationBinding:null},"storefront");
 const absent={...binding,slug:"fixture-no-entitlement-9",hostname:"fixture-no-entitlement-9-commerce.lightworldtech.com"};
 await assert.rejects(()=>assertCommercialAdmission({installationBinding:absent},"storefront"),/active company subscription/);
 await assert.rejects(()=>assertCommercialAdmission({installationBinding:absent},"pos"),/active company subscription/);
 await assert.rejects(()=>readOperatorEntitlement("/tmp/nonexistent-entitlement.json"));
});
test("new operations gate after idempotent replay, existing obligations are not gated",()=>{
 const root=resolve(__dirname,"../../src");
 for(const [file,module,anchor] of [
 ["orders/checkout-command.service.ts","storefront","if(replay)return replay;"],
 ["cashier-tills/pos-holds.service.ts","pos","if(prev)return prev;"],
 ["cashier-tills/cashier-tills.service.ts","pos","if(prev)return prev;"],
 ]){
  const source=readFileSync(resolve(root,file),"utf8");
  assert.ok(source.indexOf(anchor)>=0&&source.indexOf(anchor)<source.indexOf('await assertCommercialAdmission(this.'));
  assert.match(source,new RegExp('await assertCommercialAdmission\\(this\\.(?:cfg|config),"'+module+'"\\)'));
 }
 for(const file of ["cashier-tills/pos-cash-sales.service.ts","payments/payment-events.controller.ts","payments/hubtel-refund-callback.controller.ts","refunds/refunds.controller.ts"])assert.doesNotMatch(readFileSync(resolve(root,file),"utf8"),/assertCommercialAdmission/);
});

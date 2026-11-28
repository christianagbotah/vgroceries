import { createHmac } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { FlutterwavePaymentProvider, type FlutterwaveConfig } from "../src/payments/flutterwave-payment-provider";

const config = (): FlutterwaveConfig => ({
  secretKey: "test_secret_key_not_real_987654321",
  webhookSecret: "test_webhook_secret_not_real",
  webhookMode: "v3_secret_hash",
  returnUrl: "https://portal.varietygroceries.com/checkout/payment-return",
  technicalEmailDomain: "payments.varietygroceries.com",
  identityHmacKey: Buffer.from("11".repeat(32), "hex"),
});
function fakeFetch(...responses: unknown[]) {
  const calls: {url:string,init?:RequestInit}[]=[];
  const fetcher = (async (input:string|URL|Request,init?:RequestInit)=>{
    const url=typeof input==="string"?input:input instanceof URL?input.toString():input.url;
    calls.push({url,init});
    assert.ok(responses.length,"Unexpected request");
    return Response.json(responses.shift());
  }) as typeof fetch;
  return {fetcher,calls};
}
const input = (extra:Record<string,unknown>={})=>({
  attemptId:"a-1",merchantReference:"VG-PAY-REF1",orderReference:"VG-ORDER-1",
  method:"hosted_checkout" as const,amountMinor:12345,currency:"GHS" as const,
  payerPhone:"+233241111111",signal:new AbortController().signal,...extra,
});
const success = (extra:Record<string,unknown>={})=>({
  status:"success",data:{id:1234,tx_ref:"VG-PAY-REF1",flw_ref:"FLW-1",status:"successful",
    currency:"GHS",amount:123.45,payment_type:"mobilemoneyghana",...extra},
});
test("hosted checkout sends amount in cedis and leaves rail selection to provider",async()=>{
  const mock=fakeFetch({status:"success",data:{link:"https://checkout.flutterwave.com/v3/hosted/pay/test"}});
  const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
  const result=await provider.initiate(input());
  assert.equal(result.kind,"accepted");
  const body=JSON.parse(String(mock.calls[0].init?.body));
  assert.equal(body.amount,"123.45");
  assert.equal(body.currency,"GHS");
  assert.equal(body.tx_ref,"VG-PAY-REF1");
  assert.equal(body.payment_options,undefined);
  assert.equal(body.redirect_url,config().returnUrl);
  assert.match(body.customer.email,/^flutterwave-[a-f0-9]{32}@/);
  assert.equal(new Headers(mock.calls[0].init?.headers).get("authorization"),"Bearer "+config().secretKey);
});
test("provider redirects must target the trusted Flutterwave host",async()=>{
  const mock=fakeFetch({status:"success",data:{link:"https://example.test/collect"}});
  const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
  await assert.rejects(()=>provider.initiate(input()),/untrusted/);
});
test("valid webhook only triggers independent lookup, never marks payment paid",async()=>{
  const provider=new FlutterwavePaymentProvider(config(),fakeFetch().fetcher);
  const rawBody=Buffer.from(JSON.stringify({event:"charge.completed",data:{tx_ref:"VG-PAY-REF1",id:1234}}));
  const legacy=await provider.verifyEvent({rawBody,headers:{"verif-hash":config().webhookSecret}});
  assert.equal(legacy.verification,"lookup_required");
  const signature=createHmac("sha256",config().webhookSecret).update(rawBody).digest("base64");
  const modernProvider=new FlutterwavePaymentProvider({...config(),webhookMode:"hmac_sha256"},fakeFetch().fetcher);
  const modern=await modernProvider.verifyEvent({rawBody,headers:{"flutterwave-signature":signature}});
  assert.equal(modern.verification,"lookup_required");
  assert.equal((await modernProvider.verifyEvent({rawBody,headers:{"verif-hash":config().webhookSecret}})).verification,"invalid");
  assert.equal((await provider.verifyEvent({rawBody,headers:{"verif-hash":[config().webhookSecret,config().webhookSecret]}})).verification,"invalid");
  if(legacy.verification==="lookup_required")assert.equal(legacy.providerEventId,undefined);
  assert.equal((await provider.verifyEvent({rawBody,headers:{"verif-hash":"wrong"}})).verification,"invalid");
});
test("lookup verifies exact reference, amount, GHS, and the observed payment channel",async()=>{
  const mock=fakeFetch(success());
  const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
  const result=await provider.lookup({merchantReference:"VG-PAY-REF1",signal:new AbortController().signal});
  assert.equal(result.state,"succeeded");
  assert.equal(result.amountMinor,12345);
  assert.equal(result.currency,"GHS");
  assert.equal(result.providerReference,"VG-PAY-REF1");
  assert.equal(result.settledChannel,"mobilemoneyghana");
  assert.match(mock.calls[0].url,/verify_by_reference\?tx_ref=VG-PAY-REF1/);
  for(const changed of [{tx_ref:"WRONG"},{currency:"USD"},{amount:123.456}]){
    const p=new FlutterwavePaymentProvider(config(),fakeFetch(success(changed)).fetcher);
    const o=await p.lookup({merchantReference:"VG-PAY-REF1",signal:new AbortController().signal});
    assert.equal(o.state,"unknown");
  }
});
test("verified card brand may be persisted without capturing card secrets",async()=>{
  const p=new FlutterwavePaymentProvider(config(),fakeFetch(success({payment_type:"card",card:{type:"VISA"}})).fetcher);
  const o=await p.lookup({merchantReference:"VG-PAY-REF1",signal:new AbortController().signal});
  assert.equal(o.settledChannel,"card_visa");
});

test("sent initiation failures remain uncertain; redirects cannot leak credentials",async()=>{
 for(const body of [{status:"error"},{status:"success",data:{link:"https://checkout.flutterwave.com:444/pay"}},{status:"success",data:{link:"https://checkout.flutterwave.com/pay#bad"}}]){
  const mock=fakeFetch(body); const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
  await assert.rejects(()=>provider.initiate(input()));
  assert.equal(mock.calls[0].url,"https://api.flutterwave.com/v3/payments");
  assert.equal(mock.calls[0].init?.redirect,"error");
 }
 const mock=fakeFetch(); const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
 assert.equal((await provider.initiate(input({amountMinor:0}))).kind,"rejected");
 assert.equal(mock.calls.length,0);
});
test("lookup is exact reference and amount bound, and nonfinal attempt failure cannot reopen checkout",async()=>{
 for(const changed of [{amount:123.46},{status:"failed"},{status:"expired"}]){
  const mock=fakeFetch(success(changed)); const provider=new FlutterwavePaymentProvider(config(),mock.fetcher);
  const o=await provider.lookup({merchantReference:"VG-PAY-REF1",expectedAmountMinor:12345,signal:new AbortController().signal});
  assert.equal(o.state,"unknown");
  assert.equal(mock.calls[0].init?.redirect,"error");
 }
});
test("unsafe callback and missing webhook configuration fail before network use",()=>{
 for(const change of [{returnUrl:"http://example.test"},{returnUrl:"https://example.test:444/path"},{webhookSecret:""}])
  assert.throws(()=>new FlutterwavePaymentProvider({...config(),...change},fakeFetch().fetcher));
});

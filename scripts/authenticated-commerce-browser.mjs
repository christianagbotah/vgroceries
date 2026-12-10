/** Real browser REST acceptance; only the isolated GitHub Actions fixture. */
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createRequire} from "node:module";
if(process.env.GITHUB_ACTIONS!=="true" || process.env.VG_BROWSER_FIXTURE!=="1" ||
   process.env.NEXT_PUBLIC_API_BASE_URL!=="http://127.0.0.1:3049/api/v1")
  throw new Error("This test may run only against the isolated hosted fixture.");
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const web="http://127.0.0.1:3000",api="http://127.0.0.1:3049/api/v1";
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
async function context(){
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    return [web,new URL(api).origin].includes(u.origin)||["data:","blob:"].includes(u.protocol)?route.continue():route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(30_000);
  return {ctx,page};
}
async function login(page,email){
  // The unauthenticated account-session request is fired by the mounted
  // client effect, not SSR. Wait for it before filling controlled inputs.
  const mounted=page.waitForResponse(r=>r.url()===api+"/auth/me"&&r.request().method()==="GET");
  await page.goto(web+"/account/login?next=%2Fshop",{waitUntil:"domcontentloaded"});
  await mounted;
  await page.locator("#customer-identity").fill(email);
  await page.locator("#customer-password").fill("Commerce-test-password-2026");
  const response=page.waitForResponse(r=>r.url()===api+"/auth/sessions"&&r.request().method()==="POST");
  await page.locator("form").getByRole("button",{name:"Sign in",exact:true}).click();
  assert.equal((await response).status(),201);
  await page.waitForURL(web+"/shop");
  console.log("BROWSER_LOGIN_VERIFIED",email);
}
try{
  const {page}=await context();
  await login(page,"customer-a@example.test");
  await page.getByRole("button",{name:/^Add Fixture Rice .* to cart$/}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("vg-cart-v1")||"null")?.state?.lines?.length===1);
  await page.goto(web+"/checkout",{waitUntil:"domcontentloaded"});
  await page.locator('label[for="ful-collection"]').click();
  await page.locator("#co-name").fill("Browser Fixture Customer");
  await page.locator("#co-phone").fill("0241111111");
  await page.locator('label[for="pay-electronic"]').click();
  const submit=page.getByRole("button",{name:/^Place order/});
  await submit.waitFor();
  const orderResponse=page.waitForResponse(r=>r.url()===api+"/checkout/complete"&&r.request().method()==="POST");
  await submit.click();
  const created=await orderResponse;
  assert.equal(created.status(),201);
  const order=(await created.json()).data;
  assert.ok(order.orderId&&order.reference);
  await page.waitForURL(web+"/checkout/status/"+order.orderId);
  const pay=page.getByRole("button",{name:"Continue to secure payment"});
  await pay.waitFor();
  const initiated=page.waitForResponse(r=>r.url()===api+"/orders/"+order.orderId+"/payment-attempts"&&r.request().method()==="POST");
  await pay.click();
  const attemptResponse=await initiated;
  assert.equal(attemptResponse.status(),201);
  const attempt=(await attemptResponse.json()).data;
  assert.equal(attempt.paymentStatus,"pending");
  await page.getByText("Waiting for payment verification",{exact:true}).waitFor();
  // The browser cannot set paid state. A signed synthetic callback drives the real server verifier.
  const raw=JSON.stringify({attemptId:attempt.attemptId,eventId:"browser-fixture-capture-001"});
  const callback=()=>fetch(api+"/payments/providers/fake/events",{method:"POST",headers:{"content-type":"application/json","x-fake-signature":createHmac("sha256","synthetic-browser-fixture-only").update(raw).digest("hex")},body:raw});
  assert.equal((await callback()).status,200);
  const duplicate=await callback();assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).data.duplicate,true);
  await page.getByRole("button",{name:"Refresh payment status"}).click().catch(()=>{});
  await page.getByText("Thank you — payment confirmed!",{exact:true}).waitFor({timeout:45_000});
  await page.goto(web+"/account/orders");
  await page.getByRole("link").filter({hasText:order.reference}).waitFor();
  const foreign=await context();
  await login(foreign.page,"customer-b@example.test");
  await foreign.page.goto(web+"/account/orders");
  await foreign.page.getByText("No orders yet",{exact:true}).waitFor();
  assert.equal(await foreign.page.evaluate(async url=>(await fetch(url,{credentials:"include"})).status,api+"/orders/"+order.orderId),404);
  await page.getByRole("button",{name:"Log out"}).click();
  await page.waitForURL(web+"/account/login");
  assert.equal(await page.evaluate(async url=>(await fetch(url,{credentials:"include"})).status,api+"/orders/"+order.orderId),401);
  console.log("AUTHENTICATED_BROWSER_COMMERCE_PASS: actual browser login, checkout, pending/verified simulated payment, order history, owner isolation and logout.");
  // Reproduce the reported guest checkout failure using actual browser cookies,
  // production REST transport and the isolated fake payment provider.
  const guest=await context();
  await guest.page.goto(web+"/shop");
  await guest.page.getByRole("button",{name:/^Add Fixture Rice .* to cart$/}).click();
  await guest.page.waitForFunction(()=>JSON.parse(localStorage.getItem("vg-cart-v1")||"null")?.state?.lines?.length===1);
  await guest.page.goto(web+"/checkout",{waitUntil:"domcontentloaded"});
  await guest.page.getByRole("button",{name:"Continue as guest",exact:true}).click();
  await guest.page.locator('label[for="ful-collection"]').click();
  await guest.page.locator("#co-name").fill("Guest Browser Fixture");
  await guest.page.locator("#co-phone").fill("0241111112");
  await guest.page.locator('label[for="pay-electronic"]').click();
  const placeGuest=guest.page.getByRole("button",{name:/^Place order/});
  await placeGuest.waitFor();
  // Establish a guest capability through the public quote endpoint, without
  // placing an order. Then remove only the readable CSRF cookie, leaving the
  // original HttpOnly guest identity intact.
  assert.equal(await guest.page.evaluate(async url=>{
    const response=await fetch(url,{method:"POST",credentials:"include",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({lines:[{variantId:"var-rice",quantity:"1"}]})});
    return response.status;
  },api+"/checkout/quote"),200);
  const issued=await guest.ctx.cookies(api);
  const privateCookie=issued.find(c=>c.name==="vg_guest");
  const readableCookie=issued.find(c=>c.name==="vg_guest_csrf");
  assert.ok(privateCookie?.httpOnly&&readableCookie&&!readableCookie.httpOnly,"guest capability must have separate private and readable cookies");
  assert.ok(!issued.some(c=>c.name==="vg_session"),"guest fixture must not be signed in");
  await guest.ctx.clearCookies({name:"vg_guest_csrf"});
  await guest.page.evaluate(()=>sessionStorage.setItem("vg-csrf-token-v1","a".repeat(64)));
  assert.ok(!(await guest.ctx.cookies(api)).some(c=>c.name==="vg_guest_csrf"));
  const observed=[];
  const recordGuestResponse=r=>{
    if(r.url()===api+"/checkout/complete"&&r.request().method()==="POST") observed.push(r);
  };
  guest.page.on("response",recordGuestResponse);
  const guestCreated=guest.page.waitForResponse(r=>r.url()===api+"/checkout/complete"&&
    r.request().method()==="POST"&&r.status()===201);
  await placeGuest.click();
  const completedGuest=await guestCreated;
  const guestOrder=(await completedGuest.json()).data;
  assert.ok(guestOrder.orderId&&guestOrder.reference);
  await guest.page.waitForURL(web+"/checkout/status/"+guestOrder.orderId);
  guest.page.off("response",recordGuestResponse);
  assert.deepEqual(observed.map(r=>r.status()),[403,201],"exactly one rejected pre-mutation request and one successful retry");
  const key=observed[0].request().headers()["idempotency-key"];
  assert.match(key,/^co_[0-9a-f]{32}$/);
  assert.equal(observed[1].request().headers()["idempotency-key"],key);
  assert.deepEqual(observed[0].request().postDataJSON(),observed[1].request().postDataJSON());
  const restored=await guest.ctx.cookies(api);
  assert.equal(restored.find(c=>c.name==="vg_guest")?.value,privateCookie.value,"guest identity must not rotate");
  assert.equal(restored.find(c=>c.name==="vg_guest")?.expires,privateCookie.expires,"guest expiry must not extend");
  assert.equal(restored.find(c=>c.name==="vg_guest_csrf")?.value,readableCookie.value);
  assert.equal(observed[1].request().headers()["x-csrf-token"],readableCookie.value);
  assert.equal(await guest.page.evaluate(()=>sessionStorage.getItem("vg-csrf-token-v1")),null);
  // Replay the exact completed request using the same guest capability,
  // body and key. The backend must return the original order.
  const replay=await guest.page.evaluate(async ({url,body,key,csrf})=>{
    const response=await fetch(url,{method:"POST",credentials:"include",
      headers:{"content-type":"application/json","idempotency-key":key,"x-csrf-token":csrf},
      body:JSON.stringify(body)});
    return {status:response.status,result:await response.json()};
  },{url:api+"/checkout/complete",body:observed[1].request().postDataJSON(),key,csrf:readableCookie.value});
  assert.equal(replay.status,201);
  assert.equal(replay.result.data.orderId,guestOrder.orderId);
  const guestPay=guest.page.getByRole("button",{name:"Continue to secure payment"});
  await guestPay.waitFor();
  const guestInitiated=guest.page.waitForResponse(r=>r.url()===api+"/orders/"+guestOrder.orderId+"/payment-attempts"&&r.request().method()==="POST");
  await guestPay.click();
  const guestPayment=await guestInitiated;
  assert.equal(guestPayment.status(),201);
  const guestAttempt=(await guestPayment.json()).data;
  assert.equal(guestAttempt.paymentStatus,"pending");
  await guest.page.getByText("Waiting for payment verification",{exact:true}).waitFor();
  const guestRaw=JSON.stringify({attemptId:guestAttempt.attemptId,eventId:"browser-fixture-guest-capture-002"});
  assert.equal((await fetch(api+"/payments/providers/fake/events",{method:"POST",headers:{"content-type":"application/json",
    "x-fake-signature":createHmac("sha256","synthetic-browser-fixture-only").update(guestRaw).digest("hex")},body:guestRaw})).status,200);
  await guest.page.getByRole("button",{name:"Refresh payment status"}).click().catch(()=>{});
  await guest.page.getByText("Thank you — payment confirmed!",{exact:true}).waitFor({timeout:45_000});
  const stranger=await context();
  await stranger.page.goto(web+"/shop");
  assert.equal(await stranger.page.evaluate(async url=>(await fetch(url,{credentials:"include"})).status,api+"/orders/"+guestOrder.orderId),401);
  console.log("GUEST_BROWSER_CSRF_PAYMENT_PASS: stale account token cleared, guest cookie repaired, one bounded replay, original order retained, simulated payment verified, anonymous isolation.");

}finally{await browser.close();}

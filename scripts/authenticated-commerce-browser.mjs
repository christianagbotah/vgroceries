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
}finally{await browser.close();}

/** General template rehearsal: synthetic hosted fixture, no writes or external calls. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
assert.equal(process.env.GITHUB_ACTIONS,"true");
const root="http://127.0.0.1:3119";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:840}});
  await page.route("**/*",route=>{const r=route.request();return new URL(r.url()).origin===root&&["GET","HEAD"].includes(r.method())?route.continue():route.abort()});
  await page.goto(root+"/");
  await page.locator('[data-storefront-template="general-commerce-001"]').waitFor();
  assert.equal(await page.locator('[data-storefront-template="freshmarket-001"]').count(),0);
  assert.equal(await page.getByText("Prototype demo data",{exact:true}).count(),0);
  assert.equal(await page.getByText("Fresh groceries for Accra homes",{exact:false}).count(),0);
  assert.equal(await page.locator("footer").getByText("Available payment methods are shown at checkout.").count(),1);
  assert.equal(await page.getByRole("heading",{name:"Storefront",exact:true}).count(),1);
  await page.goto(root+"/shop");
  await page.getByRole("heading",{name:"All products",exact:true}).waitFor();
  assert.equal(await page.getByAltText("Grocery pantry selection").count(),0);
  assert.ok(await page.getByRole("button",{name:/^Add .+ to cart$/}).count()>0);
  await page.goto(root+"/categories");
  await page.getByRole("heading",{name:"Shop by category",exact:true}).waitFor();
  assert.equal(await page.locator(".category-photo-card img").count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Page must fit viewport");
  console.log("GENERAL_COMMERCE_TEMPLATE_PASS",width);
  await page.close();
 }
}finally{await browser.close()}

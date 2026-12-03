import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const base=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["localhost","127.0.0.1"].includes(base.hostname));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const width of [390,768,1024,1440,1920]){
  const page=await browser.newPage({viewport:{width,height:800},reducedMotion:"reduce"});
  await page.route("**/*",r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  await page.goto(new URL("/shop",base).href);
  const row=page.getByTestId("storefront-sticky-row");
  const announcement=page.getByTestId("storefront-announcement");
  const nav=page.getByRole("navigation",{name:"Categories",exact:true});
  await row.getByRole("searchbox",{name:"Search products"}).waitFor();
  const initial=await row.boundingBox();
  assert.ok(initial&&initial.y>0);
  assert.ok(await row.evaluate(e=>getComputedStyle(e).position==="sticky"));
  assert.ok(await announcement.evaluate(e=>getComputedStyle(e).position!=="sticky"));
  assert.ok(await row.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"header overflow "+width);
  if(width>=1024)assert.ok(await nav.isVisible());
  await page.evaluate(()=>window.scrollTo(0,Math.min(800,document.documentElement.scrollHeight-innerHeight)));
  await page.waitForFunction(()=>scrollY>150&&Math.abs(document.querySelector('[data-testid="storefront-sticky-row"]').getBoundingClientRect().top)<=1);
  const fixed=await row.boundingBox(), top=await announcement.boundingBox();
  assert.ok(fixed&&top&&Math.abs(fixed.y)<=1&&top.y+top.height<=1);
  assert.ok(fixed.height<=150,"sticky row consumes too much space "+width);
  if(width>=1024){
   const n=await nav.boundingBox();assert.ok(n&&n.y+n.height<=0,"category strip must scroll away");
   for(const name of ["Account","Wishlist","Cart, 0 items"])assert.ok(await row.getByRole("link",{name,exact:true}).isVisible());
   await row.getByRole("button",{name:"Open all grocery categories"}).click();
   await page.getByRole("menuitem",{name:"Browse all categories"}).waitFor();
   await page.keyboard.press("Escape");
  }else if(width<768){
   await row.getByRole("button",{name:"Open menu"}).click();
   await page.getByRole("navigation",{name:"Mobile navigation"}).getByRole("link",{name:"Fresh Produce",exact:true}).waitFor();
   await page.keyboard.press("Escape");
  }
  await row.getByRole("searchbox",{name:"Search products"}).fill("tomato");
  await row.getByRole("button",{name:"Search",exact:true}).click();
  await page.waitForURL(/\/shop\?query=tomato/);
  await page.goto(new URL("/manual",base).href);
  await page.getByTestId("system-manual").waitFor();
  if(width>=1024){
   const aside=page.getByRole("complementary",{name:"Manual contents"});
   await page.evaluate(()=>window.scrollTo(0,Math.min(350,document.documentElement.scrollHeight-innerHeight)));
   await page.waitForFunction(()=>scrollY>100);
   const headerBottom=await row.evaluate(e=>e.getBoundingClientRect().bottom);
   const geometry=await aside.evaluate(e=>{
     const r=e.getBoundingClientRect(), grid=e.parentElement.getBoundingClientRect();
     return {y:r.top,height:r.height,gridTop:grid.top,gridBottom:grid.bottom,offset:parseFloat(getComputedStyle(e).top)};
   });
   assert.ok(Math.abs(geometry.offset-headerBottom-16)<=2,"manual sticky offset must match header height");
   // CSS sticky legitimately releases at the end of the article grid.
   const expected=Math.min(Math.max(geometry.gridTop,geometry.offset),geometry.gridBottom-geometry.height);
   assert.ok(Math.abs(geometry.y-expected)<=2,"manual contents position "+width);
  }
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(()=>scrollY===0);
  assert.ok((await announcement.boundingBox()).y>=0);
  console.log("STOREFRONT_SINGLE_STICKY_ROW_PASS",width);
  await page.close();
 }
}finally{await browser.close();}

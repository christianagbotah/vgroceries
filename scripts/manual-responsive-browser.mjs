import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const base=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["localhost","127.0.0.1"].includes(base.hostname));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try {
 for(const width of [390,768,1440,1920]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
  await page.route("**/*",r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  await page.goto(new URL("/manual",base).href);
  const root=page.getByTestId("system-manual");
  const title=root.getByRole("heading",{name:"Variety Groceries system manual"});
  await title.waitFor();
  const contents=root.getByRole("complementary",{name:"Manual contents"});
  const article=root.getByRole("article");
  const box=await title.boundingBox(), side=await contents.boundingBox(), main=await article.boundingBox();
  assert.ok(box&&side&&main);
  assert.ok(side.x>=16&&main.x>=16&&side.x+side.width<=width-15&&main.x+main.width<=width-15,"manual gutters "+width);
  assert.ok(await root.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"manual overflow "+width);
  if(width>=1024)assert.ok(main.x-side.x-side.width>=20,"desktop column gap");
  else assert.ok(main.y-side.y-side.height>=16,"stacked layout gap");
  const search=contents.getByRole("searchbox",{name:"Search manual topics"});
  await search.fill("stock counts");
  await contents.getByRole("button",{name:"Physical stock counts",exact:true}).click();
  await article.getByRole("heading",{name:"Physical stock counts",exact:true}).waitFor();
  assert.equal(await article.getByRole("link",{name:"Open actual page"}).getAttribute("href"),"/admin/inventory/stocktakes");
  await article.getByText("Implementation limitation:",{exact:true}).waitFor();
  await search.fill("nonexistent-topic-xyz");
  await contents.getByText("No matching topics.",{exact:false}).waitFor();
  await contents.getByRole("button",{name:"Clear search"}).click();
  await contents.getByRole("button",{name:"Physical stock counts",exact:true}).waitFor();
  await article.getByRole("button",{name:"Next topic"}).click();
  await article.getByRole("heading",{name:"Branch transfers",exact:true}).waitFor();
  console.log("MANUAL_LAYOUT_PASS",width);
  await page.close();
 }
}finally{await browser.close();}

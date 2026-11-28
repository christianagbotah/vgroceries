/** Browser regression for the real shared dialog component, no live mutation or credentials. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname));
const bundle=process.argv[3];
assert.ok(bundle);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
 let nativeDialogs=0;
 page.on("dialog",async dialog=>{nativeDialogs++;await dialog.dismiss()});
 await page.route("**/*",route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===root.origin&&u.pathname==="/__app-dialog-harness")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><head></head><body><div id=harness></div></body></html>"});
  return u.origin===root.origin&&r.method()==="GET"&&u.pathname.startsWith("/_next/static/")?route.continue():route.abort();
 });
 await page.goto(new URL("/__app-dialog-harness",root).href);
 const css=readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css"));
 assert.ok(css.length>0);
 for(const filename of css)await page.addStyleTag({url:new URL("/_next/static/chunks/"+filename,root).href});
 await page.addScriptTag({path:resolve(bundle)});
 const recover=page.getByRole("button",{name:"Recover",exact:true});
 const modal=page.getByRole("alertdialog");
 const count=page.getByTestId("count");
 await recover.click();
 await modal.getByRole("button",{name:"Cancel",exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent),"Cancel");
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const g=await modal.boundingBox();
  assert.ok(g&&g.x>=0&&g.x+g.width<=width+1,"Dialog must stay in viewport");
  const buttons=await modal.getByRole("button").all();
  for(const button of buttons){const rect=await button.boundingBox();assert.ok(rect&&rect.height>=44,"Touch target height: "+JSON.stringify({width,rect}));}
 }
 await modal.getByRole("button",{name:"Cancel",exact:true}).click();
 await modal.waitFor({state:"hidden"});
 assert.equal(await count.textContent(),"0");
 await recover.click();await modal.waitFor();await page.keyboard.press("Escape");
 await modal.waitFor({state:"hidden"});assert.equal(await count.textContent(),"0");
 await recover.click();await modal.getByRole("button",{name:"Recheck stock",exact:true}).click();
 await modal.waitFor({state:"hidden"});await page.waitForFunction(()=>document.querySelector('[data-testid=count]').textContent==="1");
 await recover.click();await modal.waitFor();
 // Simulate an external data/entity change, not a click through the modal.
 await page.evaluate(()=>document.querySelector("#change-scope").click());
 await modal.waitFor({state:"hidden"});assert.equal(await count.textContent(),"1");
 await page.evaluate(()=>document.querySelector("#change-scope").click());
 assert.equal(await modal.count(),0);
 await page.getByRole("button",{name:"Deactivate",exact:true}).click();
 const danger=modal.getByRole("button",{name:"Deactivate location",exact:true});
 assert.ok((await danger.getAttribute("class")).split(/\s+/).includes("bg-destructive"));
 await modal.getByRole("button",{name:"Cancel",exact:true}).click();
 await page.getByRole("button",{name:"Notice",exact:true}).click();
 await modal.getByRole("button",{name:"OK",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-testid=result]').textContent==="notice closed");
 await page.getByRole("button",{name:"Prompt",exact:true}).click();
 const save=modal.getByRole("button",{name:"Save",exact:true});
 assert.ok(await save.isDisabled());
 await modal.getByLabel("Reason").fill("Damaged packaging");
 await save.click();await page.waitForFunction(()=>document.querySelector('[data-testid=result]').textContent==="Damaged packaging");
 assert.equal(nativeDialogs,0,"No browser native dialogs");
 console.log("APP_DIALOG_BROWSER_PASS responsive, cancel, escape, confirmation, stale scope, danger, notice, required prompt");
}finally{await browser.close()}

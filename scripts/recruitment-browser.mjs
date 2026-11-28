/** Isolated browser acceptance for actual recruitment components and intercepted REST transport. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {readdirSync} from "node:fs";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname),"Local browser harness only");
assert.ok(process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 // The isolated Bun bundle does not run under Next.js runtime bootstrapping.
 // Supply only synthetic browser environment values, not runner process.env.
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 const browserErrors=[];
 page.on("pageerror",error=>{browserErrors.push(error.message);console.error("RECRUITMENT_BROWSER_JS_ERROR",error.message)});
 const closingAt=new Date(Date.now()+86400000).toISOString();
 const vacancy={id:"synthetic-vacancy",title:"Synthetic cashier vacancy",role:"cashier",locationName:"Synthetic branch",description:"Synthetic retail job acceptance fixture.",requirements:"Synthetic previous experience.",employmentType:"full_time",closingAt};
 let invitation={userId:"synthetic-staff",name:"Synthetic staff",role:"rider",locationId:"synthetic-branch",status:"expired",expiresAt:new Date(Date.now()-86400000).toISOString(),revision:"2026-01-01T00:00:00.000Z"};
 let submissions=0,actions=[],nativeDialogs=0,unexpected=[];
 const code="SYNTHETIC-BROWSER-CODE-NOT-A-REAL-INVITATION";
 page.on("dialog",async d=>{nativeDialogs++;await d.dismiss()});
 await page.route("**/*",async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==root.origin)return route.abort();
  if(u.pathname==="/__recruitment-harness"&&r.method()==="GET")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><head></head><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&r.method()==="GET")return route.continue();
  const respond=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/api/v1/careers"&&r.method()==="GET")return respond([vacancy]);
  if(u.pathname==="/api/v1/careers/synthetic-vacancy/apply"&&r.method()==="POST"){
   const payload=r.postDataJSON();
   assert.equal(payload.consent,true);assert.equal(payload.email,"synthetic@example.test");assert.equal(payload.name,"Synthetic Applicant");
   submissions++;
   return respond({received:true},201);
  }
  if(u.pathname==="/api/v1/admin/recruitment/invitations"&&r.method()==="GET")return respond({invitations:[invitation],capped:false});
  if(u.pathname==="/api/v1/admin/recruitment/invitations/synthetic-staff/actions"&&r.method()==="POST"){
   const payload=r.postDataJSON();
   assert.equal(payload.revision,invitation.revision);actions.push(payload.action);
   invitation={...invitation,status:payload.action==="reissue"?"pending":"revoked",revision:payload.action==="reissue"?"2026-01-02T00:00:00.000Z":"2026-01-03T00:00:00.000Z",expiresAt:closingAt};
   return respond({action:payload.action,userId:invitation.userId,status:invitation.status,revision:invitation.revision,...(payload.action==="reissue"?{code,expiresAt:closingAt}:{})},201);
  }
  if(u.pathname.startsWith("/api/")||r.method()!=="GET")unexpected.push([r.method(),u.pathname]);
  return route.abort();
 });
 const mount=async screen=>{
  await page.goto(new URL("/__recruitment-harness?screen="+screen,root).href);
  const css=readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css"));assert.ok(css.length);
  for(const filename of css)await page.addStyleTag({url:new URL("/_next/static/chunks/"+filename,root).href});
  await page.addScriptTag({path:resolve(process.argv[3])});
 };
 await mount("careers");
 try{await page.getByRole("heading",{name:vacancy.title}).waitFor();}catch(error){console.error("RECRUITMENT_BROWSER_DIAGNOSTIC",{body:(await page.locator("body").innerText()).slice(0,800),browserErrors,unexpected});throw error;}
 await page.getByRole("button",{name:"Apply now"}).click();
 await page.locator('[name=name]').fill("Synthetic Applicant");
 await page.locator('[name=email]').fill("synthetic@example.test");
 await page.locator('[name=phone]').fill("0241234567");
 await page.locator('[name=locality]').fill("Synthetic locality");
 await page.locator('[name=experience]').fill("Synthetic retail experience for browser acceptance.");
 const consent=page.locator('[name=consent]');
 assert.equal(await consent.isChecked(),false);
 await page.getByRole("button",{name:"Submit application"}).click();
 assert.equal(submissions,0,"No submission without consent");
 await consent.check();
 await page.getByRole("button",{name:"Submit application"}).click();
 await page.getByRole("heading",{name:"Application received"}).waitFor();
 assert.equal(submissions,1);
 assert.ok(await page.getByText("This is not an offer of employment or a staff account.",{exact:false}).isVisible());
 await mount("invitations");
 await page.getByText("Synthetic staff",{exact:true}).waitFor();
 const replace=page.getByRole("button",{name:"Replace code",exact:true});
 const dialog=page.getByRole("alertdialog");
 await replace.click();await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
 assert.equal(actions.length,0);
 await replace.click();await dialog.getByRole("button",{name:"Replace code",exact:true}).click();
 await page.getByText(code,{exact:true}).waitFor();
 assert.deepEqual(actions,["reissue"]);
 assert.ok(await replace.isDisabled());
 await page.getByRole("button",{name:"Done — hide code"}).click();
 await page.getByText(code,{exact:true}).waitFor({state:"hidden"});
 await page.getByRole("button",{name:"Revoke",exact:true}).click();
 await dialog.getByRole("button",{name:"Revoke code",exact:true}).click();
 await page.getByText("rider · revoked",{exact:true}).waitFor();
 assert.deepEqual(actions,["reissue","revoke"]);
 assert.ok(await page.getByRole("button",{name:"Revoke",exact:true}).isDisabled());
 assert.equal(nativeDialogs,0);assert.deepEqual(unexpected,[]);assert.deepEqual(browserErrors,[]);
 assert.equal(await page.evaluate(code=>Object.values(localStorage).concat(Object.values(sessionStorage)).some(v=>v.includes(code)),code),false);
 console.log("RECRUITMENT_BROWSER_PASS consent, one submission, cancel, replacement, hide code, revoke, no native dialogs or token persistence");
}finally{await browser.close()}

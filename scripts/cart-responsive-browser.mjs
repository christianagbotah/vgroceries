/** Isolated cart geometry and local removal acceptance; never submits an order. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const root = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost"].includes(root.hostname), "Local QA only");
const browser = await chromium.launch({ headless: true,
  ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await page.route("**/*", route => {
    const request = route.request();
    return new URL(request.url()).origin === root.origin && ["GET","HEAD"].includes(request.method())
      ? route.continue() : route.abort();
  });
  // The demo catalogue lookup may use a POST read operation; allow only that
  // exact local lookup if required by the existing registry.
  await page.route("**/api/mock/v1/**", route => {
    const req = route.request();
    const url = new URL(req.url());
    const safe = url.origin === root.origin && (["GET","HEAD"].includes(req.method()) ||
      (req.method() === "POST" && /\/by-variants$/.test(url.pathname)));
    return safe ? route.continue() : route.abort();
  });
  await page.goto(new URL("/shop",root).href);
  await page.waitForLoadState("networkidle",{timeout:15000}).catch(()=>{});
  const purchaseRows=page.locator("[data-product-purchase-row]");
  await purchaseRows.first().waitFor();
  for(const width of [320,360,390,430,640,768,1024,1280,1440]){
    await page.setViewportSize({width,height:844});
    const rows=await purchaseRows.evaluateAll(elements=>elements.map(el=>{
      const price=el.querySelector("[data-product-price]"),button=el.querySelector("button"),card=el.closest("article");
      if(!button)return null;
      const rect=x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
      return {row:rect(el),price:rect(price),button:rect(button),card:rect(card),
        label:getComputedStyle(button.querySelector("[data-product-add-label]")).display,
        icons:button.querySelectorAll("svg").length,overflow:el.scrollWidth>el.clientWidth+1};
    }).filter(Boolean));
    assert.ok(rows.length>0,"Purchasable product cards must exist");
    for(const g of rows){
      assert.ok(g.price.right<=g.button.x+1&&g.button.right<=g.row.right+1&&!g.overflow,`Price and add action must not overlap at ${width}px`);
      assert.ok(g.price.bottom>g.button.y&&g.price.y<g.button.bottom,`Price and action share a row at ${width}px`);
      assert.ok(g.button.h>=44&&g.button.w>=44,"Preserve touch target");
      assert.ok(g.icons===2,"Cart plus icon");
      assert.equal(g.label==="none",width<640||g.card.w-2<218);
      if(g.label==="none")assert.ok(g.button.w<=45,"Icon-only action must remain compact");
    }
    console.log("PRODUCT_PRICE_CART_ROW_PASS",width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:/^Add .+ to cart$/}).first().click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("vg-cart-v1")||"null")?.state?.lines?.length>0);
  await page.goto(new URL("/cart",root).href);
  const row=page.locator("[data-cart-line-actions]").first();
  await row.waitFor();
  const remove=row.getByRole("button",{name:/^Remove .+ from cart$/});
  const quantity=row.getByRole("group",{name:/Quantity of /});
  await quantity.waitFor();
  for (const width of [320,360,390,430,768,1280]) {
    await page.setViewportSize({width,height:844});
    const g=await row.evaluate(el=>{
      const rect=x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right};};
      const group=el.querySelector('[role="group"]'), del=el.querySelector('button[aria-label^="Remove "]');
      const controls=Array.from(group.querySelectorAll("button,input"));
      const probe=document.createElement("span");probe.className="text-destructive";el.append(probe);
      const danger=getComputedStyle(probe).color;probe.remove();
      return {row:rect(el),group:rect(group),del:rect(del),controls:controls.map(rect),
        icon:rect(del.querySelector("svg")), label:getComputedStyle(del.querySelector("span")).display,
        color:getComputedStyle(del).color,danger,overflow:el.scrollWidth>el.clientWidth+1};
    });
    assert.equal(g.controls.length,3);
    assert.ok(g.controls.every(c=>Math.abs((c.y+c.h/2)-(g.del.y+g.del.h/2))<=1),"Quantity and removal must share a row");
    assert.ok(g.controls.every(c=>c.h>=44)&&g.del.h>=48&&g.del.w>=48,"Touch targets");
    assert.ok(g.group.right<=g.del.x&&g.del.right<=g.row.right+1&&g.row.right<=width+1&&!g.overflow,"No overlap or overflow");
    assert.ok(Math.abs(g.del.right-g.row.right)<=1,"Trash must align to far right");
    assert.ok(g.icon.w>=24&&g.icon.h>=24,"Trash icon must be at least 24px");
    assert.ok(g.controls[1].w>=28,"Editable quantity must retain usable width");
    assert.equal(g.label==="none",width<640);
    assert.equal(g.color,g.danger,"Removal must use danger foreground");
    console.log("CART_ROW_PASS",width);
  }
  // Override only the isolated mock catalogue lookup, never checkout or payment.
  let sellable="3",stockReads=0;
  await page.route("**/api/mock/v1/**/by-variants",async route=>{
    const request=route.request();
    assert.equal(new URL(request.url()).origin,root.origin);
    assert.equal(request.method(),"POST");
    const response=await route.fetch({maxRedirects:0});
    assert.ok(response.ok());
    const json=await response.json();
    assert.ok(Array.isArray(json.data),"Expected demo catalogue response");
    for(const product of json.data)for(const variant of product.variants){
      variant.availableToSell=sellable;
      variant.isAvailable=Number(sellable)>0;
    }
    stockReads++;
    await route.fulfill({response,json});
  });
  await page.reload();
  await page.getByText("Last checked: 3",{exact:false}).first().waitFor();
  const readQty=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("vg-cart-v1")).state.lines[0].quantity);
  const input=quantity.getByRole("textbox");
  const oldQty=await readQty();
  let priorReads=stockReads;
  await input.fill("5");
  await input.press("Tab");
  await page.getByText(/You requested 5, but only 3/).waitFor();
  assert.equal(await readQty(),oldQty,"Overstock input must not silently change the cart");
  assert.ok(stockReads>priorReads);
  await input.fill("2");
  await input.press("Tab");
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("vg-cart-v1")).state.lines[0].quantity==="2");
  await page.getByText("Last checked: 3",{exact:false}).first().waitFor();
  sellable="1";priorReads=stockReads;
  await quantity.getByRole("button",{name:"Increase quantity"}).click();
  await page.getByText(/You requested 3, but only 1/).waitFor();
  assert.equal(await readQty(),"2","A newer stock withdrawal must reject the increment");
  await page.getByRole("button",{name:"Resolve unavailable quantities"}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Resolve unavailable quantities"}).isDisabled(),true);
  assert.ok(stockReads>priorReads);
  console.log("CART_LIVE_STOCK_CAP_PASS");
  await remove.click();
  await page.getByText("Your cart is empty",{exact:true}).waitFor();
  console.log("CART_REMOVE_PASS");
} finally { await browser.close(); }

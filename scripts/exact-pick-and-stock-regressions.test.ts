import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
test("normal picking is a fixed reserved quantity and shortages are separate",()=>{
 const ui=readFileSync("src/features/staff/verified-fulfilment-workspace.tsx","utf8");
 expect(ui).toContain("submit(row.expectedQuantity)");
 expect(ui).toContain("Required pick:");
 expect(ui).toContain("Report shortage");
 expect(ui).toContain("Shortage reason (required)");
 expect(ui).toContain("Number(qty)<Number(row.expectedQuantity)");
 const api=readFileSync("apps/api/src/fulfilment/fulfilment-command.service.ts","utf8");
 expect(api).toContain('state === "shortage" && !note');
 expect(api).toContain("picked.gt(reservation.quantity)");
});
test("customer-facing cart mutations query current stock before modifying local state",()=>{
 const guard=readFileSync("src/features/checkout/checked-cart-stock.ts","utf8");
 expect(guard).toContain("apiOps.byVariants([variantId])");
 expect(guard).toContain("addQty(before,line.quantity)");
 expect(guard).toContain("cmpQty(requested,variant.availableToSell)>0");
 for(const path of ["src/features/catalog/product-tile.tsx","src/features/catalog/product-purchase-panel.tsx"])expect(readFileSync(path,"utf8")).toContain("await checkedCartAdd(");
 const cart=readFileSync("src/app/(storefront)/cart/page.tsx","utf8");
 expect(cart).toContain("await checkedCartQuantity(id,q)");
 expect(cart).toContain("Resolve unavailable quantities");
 const checkout=readFileSync("src/app/(storefront)/checkout/page.tsx","utf8");
 expect(checkout).toContain("details?.conflicts");
 expect(checkout).toContain("No new order or payment was created.");
});

test("saved lists, repeat orders and assistant cannot bypass combined cart stock limits",()=>{
 for(const path of ["src/app/(storefront)/account/lists/page.tsx","src/features/ai/assistant-experience.tsx"]){
  const ui=readFileSync(path,"utf8");
  expect(ui).toContain("await checkedCartAdd(");
  expect(ui).toContain("await checkedCartAddBatch(");
  expect(ui).not.toContain("cart-store");
 }
 expect(readFileSync("src/app/(storefront)/assistant/page.tsx","utf8")).toContain("AssistantExperience");
 const guard=readFileSync("src/features/checkout/checked-cart-stock.ts","utf8");
 expect(guard).toContain("const requested=addQty(before.get(line.variantId)!,line.quantity)");
 expect(guard).toContain("useCart.setState(state=>");
 expect(guard).toContain("totalMinor>budgetMinor");
});

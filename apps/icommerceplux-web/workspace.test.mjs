import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {workspaceUrl} from "./workspace.mjs";
test("workspace link uses exact independent merchant origin and staff login",()=>{
 assert.equal(workspaceUrl(" Adom-Shop "),"https://adom-shop-commerce.lightworldtech.com/staff/login");
 for(const v of ["www","admin","ab","a--b","http://evil.example","adom.evil.example","../adom","adom/../../evil","a".repeat(24),"a@evil","a b","-abc","abc-",""])assert.throws(()=>workspaceUrl(v));
});
test("separate frontend does not collect merchant secrets or embed Variety Groceries",()=>{
 const html=readFileSync(new URL("./index.html",import.meta.url),"utf8");
 assert.match(html,/<title>iCommercePlux/);
 assert.ok(!html.includes("Variety Groceries"));
 assert.ok(!/type=["']password/.test(html));
 assert.ok(html.includes('connect-src \'none\''));
 assert.ok(html.includes("does not establish that a tenant exists"));
});

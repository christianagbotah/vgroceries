#!/usr/bin/env node
/**
 * Route sweep — curls every implemented route and reports HTTP status.
 * Dynamic segments are resolved with seeded demo instances.
 * Usage: node scripts/route-sweep.mjs [baseUrl]
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const BASE = process.argv[2] || "http://localhost:3000";
const APP = join(process.cwd(), "src", "app");

// Seeded demo instances for each dynamic route.
const DYNAMIC = {
  "/categories/[slug]": "beverages",
  "/products/[slug]": "farm-eggs",
  "/checkout/status/[id]": "ord_1011",
  "/account/orders/[id]": "ord_1011",
  "/account/returns/[id]": "ret_2001",
  "/admin/orders/[id]": "ord_1011",
  "/admin/products/[id]": "prd_egg",
  "/admin/returns/[id]": "ret_2001",
  "/rider/jobs/[id]": "job_5001",
};

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry === "page.tsx") out.push(full);
  }
  return out;
}

function toRoute(file) {
  const rel = relative(APP, file).replace(/[/\\]page\.tsx$/, "");
  // Drop route groups like (storefront)
  const segs = rel.split(/[/\\]/).filter((s) => !s.startsWith("("));
  const route = "/" + segs.join("/");
  return route === "/" ? "/" : route;
}

const files = walk(APP).sort();
const raw = files.map(toRoute);
const routes = raw.map((r) => (DYNAMIC[r] ? r.replace(/\[[^\]]+\]/, DYNAMIC[r]) : r));
const skipped = routes.filter((r) => r.includes("["));

let pass = 0;
const failures = [];
for (const route of routes) {
  const code = await fetch(BASE + route, { redirect: "follow" }).then((r) => r.status);
  if (code === 200) pass++;
  else failures.push(`${code} ${route}`);
  console.log(`${code === 200 ? "PASS" : "FAIL"} ${code} ${route}`);
}

console.log(`\nRESULT: ${pass}/${routes.length} routes HTTP 200`);
if (skipped.length) console.log(`Skipped (no seed): ${skipped.join(", ")}`);
if (failures.length) {
  console.log("Failures:\n" + failures.join("\n"));
  process.exit(1);
}

// Verify the canonical-host-only security policy on the actual compiled server.
// No external requests: Host is set on the local test server connection.
const local = new URL(BASE);
if (["127.0.0.1", "localhost"].includes(local.hostname)) {
  for (const route of ["/", "/checkout", "/staff/login"]) {
    const response = await fetch(BASE + route, {headers: {host: "portal.varietygroceries.com"}, redirect: "manual"});
    if (response.status !== 200) throw Error("Canonical portal route failed: " + route);
    const h = response.headers;
    if (h.get("strict-transport-security") !== "max-age=31536000" ||
        h.get("x-content-type-options") !== "nosniff" ||
        h.get("referrer-policy") !== "strict-origin-when-cross-origin" ||
        !h.get("content-security-policy-report-only")?.includes("object-src 'none'") ||
        !h.get("content-security-policy-report-only")?.includes("frame-ancestors 'none'") ||
        h.has("content-security-policy"))
      throw Error("Canonical portal security header policy mismatch: " + route);
    await response.body?.cancel();
  }
  const preview = await fetch(BASE + "/", {headers: {host: "localhost"}, redirect: "manual"});
  if (preview.headers.has("strict-transport-security") || preview.headers.has("content-security-policy-report-only"))
    throw Error("Canonical host policy unexpectedly applied to preview");
  await preview.body?.cancel();
  console.log("CANONICAL_PORTAL_SECURITY_HEADERS_PASS report-only CSP, HSTS, referrer, nosniff, preview isolation");
}

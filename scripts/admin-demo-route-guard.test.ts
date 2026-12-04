import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

describe("admin demo route deployment boundary", () => {
  test("demo controls are not rendered unless the explicit UAT flag is enabled", () => {
    const route = read("src/app/admin/demo/page.tsx");
    expect(route).not.toContain('"use client"');
    expect(route).toContain('process.env.UAT_DEMO_LOGIN !== "1"');
    expect(route).toContain("notFound()");
    expect(route).toContain("export const dynamic = \"force-dynamic\"");
  });

  test("mock API stays isolated from backend mode unless explicit UAT demo access is requested", () => {
    const route = read("src/app/api/mock/v1/[...path]/route.ts");
    expect(route).toContain('process.env.UAT_DEMO_LOGIN === "1"');
    expect(route).toContain('req.headers.get("x-variety-demo") === "staff"');
    expect(route).toContain("if (backendMode && !(uatDemoEnabled && staffDemoRequest))");
  });

  test("staff demo selector is not exposed unless explicit UAT mode is enabled", () => {
    expect(read("src/app/staff/login/page.tsx")).toContain('process.env.UAT_DEMO_LOGIN === "1"');
  });
});

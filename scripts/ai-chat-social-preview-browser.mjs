import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await page.goto(new URL("/", base).href);
    const launcher = page.getByTestId("ai-chat-launcher");
    await launcher.waitFor({ state: "visible" });
    assert.equal(await launcher.getAttribute("href"), "/assistant");
    assert.equal(await launcher.getAttribute("aria-label"), "Open Variety Groceries shopping assistant");
    const box = await launcher.boundingBox();
    assert.ok(box && box.height >= 48 && box.x >= 0 && box.x + box.width <= width, `launcher geometry at ${width}px`);
    if (width < 768) {
      const nav = await page.getByRole("navigation", { name: "Mobile storefront navigation" }).boundingBox();
      assert.ok(nav && box.y + box.height <= nav.y - 8, "chat launcher must sit above the mobile navigation");
      const trackCard = await page.locator('a[href="/track"]').first().boundingBox();
      assert.ok(trackCard, "home page track-order card must be present");
      const overlapsTrackCard = box.x < trackCard.x + trackCard.width && box.x + box.width > trackCard.x && box.y < trackCard.y + trackCard.height && box.y + box.height > trackCard.y;
      assert.ok(!overlapsTrackCard, "chat launcher must not cover the home-page track-order card");
    }
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), "https://varietygroceries.com/social-preview-20261204-v2.jpg");
    assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute("content"), "summary_large_image");
    await launcher.click();
    await page.waitForURL(/\/assistant$/);
    assert.equal(await page.getByTestId("ai-chat-launcher").count(), 0, "launcher is hidden on its own assistant page");
    console.log("AI_CHAT_SOCIAL_PREVIEW_PASS", width);
    await page.close();
  }
} finally {
  await browser.close();
}

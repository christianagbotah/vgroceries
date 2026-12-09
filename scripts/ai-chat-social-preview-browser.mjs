import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  for (const width of [360, 390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await page.goto(new URL("/", base).href);
    const launcher = page.getByTestId("ai-chat-launcher");
    await launcher.waitFor({ state: "visible" });
    assert.equal(await launcher.getAttribute("aria-label"), "Expand shopping assistant launcher");
    assert.equal(await launcher.getAttribute("aria-expanded"), "false");
    const box = await launcher.boundingBox();
    assert.ok(box && box.width >= 44 && box.width <= 56 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, `collapsed launcher geometry at ${width}px`);
    if (width < 768) {
      const nav = await page.getByRole("navigation", { name: "Mobile storefront navigation" }).boundingBox();
      assert.ok(nav && box.y + box.height <= nav.y - 8, "chat launcher must sit above the mobile navigation");
      const trackCard = await page.locator('a[href="/track"]').first().boundingBox();
      if (trackCard) {
        const overlapsTrackCard = box.x < trackCard.x + trackCard.width && box.x + box.width > trackCard.x && box.y < trackCard.y + trackCard.height && box.y + box.height > trackCard.y;
        assert.ok(!overlapsTrackCard, "chat launcher must not cover the home-page track-order card");
      }
    }
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), "https://varietygroceries.com/social-preview-20261204-v2.jpg");
    assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute("content"), "summary_large_image");
    if (width >= 768) await launcher.hover();
    else await launcher.click();
    await page.waitForFunction(() => document.querySelector('[data-testid="ai-chat-launcher"]')?.getAttribute("aria-expanded") === "true");
    // Moving from the icon across a changing launcher boundary used to
    // collapse the action controls before the user could open the dialog.
    // Expansion must remain stable until the explicit collapse action.
    await page.mouse.move(8, 8);
    assert.equal(await launcher.getAttribute("aria-expanded"), "true", "pointer movement must not collapse the expanded launcher");
    await page.getByTestId("ai-chat-open").waitFor({ state: "visible" });
    assert.equal(await launcher.getAttribute("aria-expanded"), "true");
    assert.equal(await launcher.getAttribute("aria-label"), "Shopping assistant launcher");
    await page.getByTestId("ai-chat-open").click();
    const dialog = page.getByTestId("ai-chat-dialog");
    await dialog.waitFor({ state: "visible" });
    await dialog.getByRole("heading", { name: "Variety shopping assistant" }).waitFor({ state: "visible" });
    await dialog.getByLabel("Your question").waitFor({ state: "visible" });
    assert.ok(await dialog.boundingBox(), "assistant must open in a visible modal");
    const modal = await dialog.boundingBox();
    assert.ok(modal && modal.x >= 0 && modal.y >= 0 && modal.x + modal.width <= width && modal.y + modal.height <= 900, `modal margins at ${width}px`);
    await page.getByRole("button", { name: "Close" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await launcher.getAttribute("aria-expanded"), "true", "modal close returns to the expanded launcher");
    await page.getByTestId("ai-chat-collapse").click();
    assert.equal(await launcher.getAttribute("aria-expanded"), "false", "collapse control returns focus and collapses the launcher");
    await page.goto(new URL("/assistant", base).href);
    await page.getByRole("heading", { name: "Ask for what you need — we'll find it" }).waitFor({ state: "visible" });
    assert.equal(await page.getByTestId("ai-chat-launcher").count(), 0, "standalone assistant route must not show a duplicate launcher");
    console.log("AI_CHAT_FLOATING_MODAL_PASS", width);
    await page.close();
  }
} finally {
  await browser.close();
}

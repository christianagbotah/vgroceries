import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { productImageFor } from "../src/lib/product-image-map";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("rich storefront visual system", () => {
  test("mock catalogue uses photographic product imagery instead of sketch svg placeholders", () => {
    const tomato = productImageFor("fresh-tomatoes");
    const unknown = productImageFor("unknown-product");

    expect(tomato).toStartWith("https://images.unsplash.com/");
    expect(tomato).not.toEndWith(".svg");
    expect(unknown).toStartWith("https://images.unsplash.com/");
  });

  test("homepage contains the approved rich grocery composition", () => {
    const page = read("src/app/(storefront)/page.tsx");

    expect(page).toContain("<StorefrontEditorialHero content={homepageContent} />");
    const hero = read("src/features/catalog/storefront-editorial-hero.tsx");
    expect(hero).toContain("buildStorefrontHeroSlides");
    expect(hero).toContain("Fresh choices");
    expect(hero).toContain("Fill the pantry");
    expect(hero).toContain("useReducedMotion");
    expect(page).toContain("Fresh Groceries");
    expect(page).toContain("category-image-grid");
    expect(page).toContain("storefront-promo-grid");
    expect(page).toContain("Featured products");
  });

  test("hero headline and photography are visible before client hydration", () => {
    const hero = read("src/features/catalog/storefront-editorial-hero.tsx");
    // Both image and headline must render immediately, before hydration.
    expect(hero.match(/key=\{current\.id\}\s+initial=\{false\}/g)).toHaveLength(2);
    expect(hero).toContain("alt={current.alt}");
    expect(hero).toContain('id="home-hero-title"');
    expect(hero).toContain('data-hero-interactive={hydrated ? "true" : "false"}');
    expect(hero).toContain("disabled={!hydrated}");
    expect(hero).toContain('mode={reduceMotion ? "sync" : "wait"}');
  });

  test("legacy Z logo is fully retired from public branding and metadata", () => {
    const legacyLogo = read("public/logo.svg");
    const mark = read("public/brand/variety-mark.svg");
    const layout = read("src/app/layout.tsx");

    expect(legacyLogo).not.toContain("z-breathe");
    expect(legacyLogo).toContain("Variety Groceries official gold VG monogram");
    expect(read("public/brand/variety-lockup.svg")).toContain("Variety Groceries official gold VG logo");
    expect(legacyLogo).toBe(mark);
    expect(layout).toContain('icon: "/brand/variety-mark.svg"');
    expect(layout).toContain('apple: "/brand/variety-mark.svg"');
  });

  test("storefront shell uses official VG branding and commerce-style header/footer", () => {
    const shell = read("src/components/layout/storefront-shell.tsx");

    expect(shell).toContain("/brand/variety-lockup.svg");
    expect(shell).toContain("All Categories");
    expect(shell).toContain("Deliver to");
    expect(shell).toContain("storefront-footer-rich");
    expect(shell).toContain("<Brand compact inverse />");
  });

  test("product tiles expose rich photo cards and clear add-to-cart action", () => {
    const tile = read("src/features/catalog/product-tile.tsx");

    expect(tile).toContain("product-card-photo");
    expect(tile).toContain("data-product-purchase-row");
    expect(tile).toContain("data-product-add-label");
    expect(tile).toContain("to cart`");
    expect(tile).toContain("Wishlist");
  });

  test("product tiles prefer approved featured media for both display and cart snapshots", () => {
    const tile = read("src/features/catalog/product-tile.tsx");

    expect(tile).toContain("product.featuredImage?.url ?? product.image");
    expect(tile).toContain("const productImage");
    expect(tile).toContain("image: productImage");
  });

  test("product detail renders the approved featured image and ordered gallery thumbnails", () => {
    const product = read("src/app/(storefront)/products/[slug]/page.tsx");

    expect(product).toContain('from "@/features/catalog/product-media-gallery"');
    expect(product).toContain("<ProductMediaGallery");
    expect(product).toContain("featuredImage={entry.featuredImage}");
    expect(product).toContain("gallery={entry.gallery}");
    expect(product).toContain("fallbackImage={entry.image}");
  });

  test("shop, category and product routes carry the rich visual system beyond the homepage", () => {
    const shop = read("src/app/(storefront)/shop/page.tsx");
    const categories = read("src/app/(storefront)/categories/page.tsx");
    const category = read("src/app/(storefront)/categories/[slug]/page.tsx");
    const product = read("src/app/(storefront)/products/[slug]/page.tsx");

    expect(shop).toContain("shop-rich-header");
    expect(categories).toContain("category-photo-card");
    expect(categories).toContain("categoryImageFor");
    expect(category).toContain("category-rich-hero");
    expect(product).toContain("product-detail-photo");
    expect(product).not.toContain("Representative product art");
  });
});

test("FreshMarket hero keeps the real carousel, category navigation and accessible playback", () => {
  const hero = read("src/features/catalog/storefront-editorial-hero.tsx");
  expect(hero).toContain('data-storefront-template="freshmarket-001"');
  for (const marker of ["storefrontHeroImage","storefrontProducePromoImage","storefrontPantryPromoImage","window.setInterval","document.visibilityState","onMouseEnter","onFocusCapture","ArrowLeft","ArrowRight","Pause featured slideshow","aria-current","useReducedMotion","href={current.ctaHref}","href={current.secondaryCtaHref}",'href="/track"',"md:grid-cols-4","md:grid-cols-[46%_54%]"]) expect(hero).toContain(marker);
  for (const unsupported of ["100% Organic","12K Reviews","4.9/5","Same Day Delivery"]) expect(hero).not.toContain(unsupported);
});

test("hero primary and secondary actions share one equal-width row at every breakpoint", () => {
  const hero = read("src/features/catalog/storefront-editorial-hero.tsx");
  const start = hero.indexOf("data-hero-actions");
  expect(start).toBeGreaterThan(0);
  const actions = hero.slice(start, hero.indexOf("</div>", start));
  expect(actions).toContain("grid w-full min-w-0 grid-cols-2 items-stretch");
  expect(actions).not.toContain("flex-wrap");
  expect(actions).not.toMatch(/(?:sm:|md:|lg:|xl:)grid-cols-/);
  expect(actions.match(/h-full min-h-12 w-full min-w-0/g)).toHaveLength(2);
  expect(actions.match(/min-w-0 break-words \[overflow-wrap:anywhere\]/g)).toHaveLength(2);
  expect(actions.match(/hidden size-3.5 shrink-0 min-\[360px\]:block/g)).toHaveLength(2);
  expect(actions).toContain("href={current.ctaHref}");
  expect(actions).toContain("href={current.secondaryCtaHref}");
});

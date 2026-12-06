import {test,expect} from "bun:test";
import {readFileSync} from "node:fs";
import {publicBusinessIdentitySchema} from "../packages/contracts/src/business-identity";
test("public identity accepts arbitrary legitimate business names and excludes private fields",()=>{
 expect(publicBusinessIdentitySchema.parse({businessName:"Example Electronics"})).toEqual({businessName:"Example Electronics"});
 for(const value of [{businessName:""},{businessName:"x\ny"},{businessName:"Store",registrationNumber:"private"},{businessName:"Store",credentials:{}}])expect(publicBusinessIdentitySchema.safeParse(value).success).toBe(false);
});
test("storefront identity is resolved once at layout and consumed by header/footer",()=>{
 const layout=readFileSync("src/app/(storefront)/layout.tsx","utf8");
 const shell=readFileSync("src/components/layout/storefront-shell.tsx","utf8");
 const controller=readFileSync("apps/api/src/admin-configuration/public-business.controller.ts","utf8");
 expect(layout).toContain("await getPublicBusinessIdentity()");
 expect(layout).toContain("<BusinessIdentityProvider identity={identity}>");
 expect(shell).toContain('businessName==="Variety Groceries"');
 expect(shell).toContain("Search {businessName}");
 expect(shell).toContain("{new Date().getFullYear()} {businessName}");
 expect(controller).toContain('select:{businessName:true}');
 expect(controller).toContain('@Get("business-contact")');
});

test("tenant logo projection is a bounded inert raster rather than an arbitrary public URL",()=>{
 const value={businessName:"Example Electronics",logoDataUrl:"data:image/webp;base64,UklGRgAAAAA="};
 expect(publicBusinessIdentitySchema.safeParse(value).success).toBe(true);
 for(const logoDataUrl of ["https://other.example/logo.svg","javascript:alert(1)","data:image/svg+xml;base64,PHN2Zz4=","data:image/webp;base64,"+"A".repeat(180000)])expect(publicBusinessIdentitySchema.safeParse({...value,logoDataUrl}).success).toBe(false);
 const settings=readFileSync("src/app/admin/settings/page.tsx","utf8");
 expect(settings).toContain("<BusinessBrandingSettings/>");
 expect(readFileSync("src/components/layout/storefront-shell.tsx","utf8")).toContain("logoDataUrl ? <Image");
});

import {configuredMerchantOrigin,merchantMetadata} from "../src/features/business/merchant-metadata";
test("dedicated SaaS metadata never reuses Variety social previews or foreign canonical host",()=>{
 const legacy={title:"Variety Groceries",openGraph:{images:["https://varietygroceries.com/preview.jpg"]}};
 const origin=configuredMerchantOrigin("adom-commerce.lightworldtech.com");
 expect(origin).toBe("https://adom-commerce.lightworldtech.com");
 for(const invalid of ["https://evil.example","adom-commerce.lightworldtech.com/evil","adom--shop-commerce.lightworldtech.com","adom-commerce.lightworldtech.com.evil.example"])expect(()=>configuredMerchantOrigin(invalid)).toThrow();
 const custom=merchantMetadata({businessName:"Adom Electronics"},origin,legacy);
 expect(custom.applicationName).toBe("Adom Electronics");
 expect(JSON.stringify(custom)).not.toContain("varietygroceries.com");
 expect(custom.robots).toEqual({index:false,follow:false});
 expect(merchantMetadata({businessName:"Variety Groceries"},null,legacy)).toEqual(legacy);
 expect(JSON.stringify(merchantMetadata({businessName:"Storefront"},origin,legacy))).not.toContain("Variety Groceries");
});

import {brandPaletteSchema,brandPaletteUpdateSchema} from "../packages/contracts/src/business-identity";
test("brand palettes are bounded, contrast-safe fixed design tokens",()=>{
 const css=readFileSync("src/app/globals.css","utf8");
 const luminance=(hex:string)=>{
  const channels=hex.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
 };
 for(const p of brandPaletteSchema.options){
  const block=css.split('body[data-merchant-palette="'+p+'"] {')[1].split("}")[0];
  const primary=block.match(/--primary:(#[0-9a-f]{6});/)![1];
  const darkBlock=css.split('body.dark[data-merchant-palette="'+p+'"] {')[1].split("}")[0];
  const dark=darkBlock.match(/--primary:(#[0-9a-f]{6});/)![1];
  expect(1.05/(luminance(primary)+.05)).toBeGreaterThanOrEqual(4.5);
  expect((luminance(dark)+.05)/(luminance("#171d26")+.05)).toBeGreaterThanOrEqual(4.5);
  expect(publicBusinessIdentitySchema.safeParse({businessName:"Merchant",palette:p}).success).toBe(true);
 }
 for(const invalid of ["url(https://example.test)","#fff","--primary:red","<script>"])expect(brandPaletteUpdateSchema.safeParse({version:1,palette:invalid}).success).toBe(false);
 expect(brandPaletteUpdateSchema.safeParse({version:1,palette:null}).success).toBe(true);
 expect(readFileSync("src/app/layout.tsx","utf8")).toContain("data-merchant-palette={identity.palette}");
});

import {isGeneralCommerceStorefront} from "../src/features/business/storefront-template";
test("dedicated installations choose neutral retail template without changing Variety default",()=>{
 expect(isGeneralCommerceStorefront({})).toBe(false);
 expect(isGeneralCommerceStorefront({ICOMMERCEPLUX_TENANT_HOSTNAME:"adom-commerce.lightworldtech.com"})).toBe(true);
 const home=readFileSync("src/features/catalog/general-commerce-home.tsx","utf8");
 expect(home).toContain('data-storefront-template="general-commerce-001"');
 expect(home).toContain("getCategories()");
 expect(home).toContain("getShopData(");
 for(const marker of ["Variety Groceries","fresh-produce","storefrontHeroImage","categoryImageFor","demoTrack"])expect(home).not.toContain(marker);
 expect(readFileSync("src/app/(storefront)/page.tsx","utf8")).toContain("if(isGeneralCommerceStorefront())return <GeneralCommerceHome/>");
});

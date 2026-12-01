/**
 * Shared API contracts — catalogue (public storefront + staff admin).
 * Response shapes mirror the mock router exactly; the proposed REST
 * rendering lives in docs/openapi.yaml (paths /api/v1/catalog/*).
 */

import type { Paged } from "./common";
import {z} from "zod";
import type { CatalogMediaImage } from "./catalog-media";

/* ---------------- public storefront ---------------- */

export interface CatalogVariant {
  id: string;
  name: string;
  unit: string;
  unitSize: string;
  priceMinor: number;
  priceLabel: string;
  compareAtPriceMinor?: number;
  compareAtLabel?: string;
  barcode?: string;
  purchaseUnit?: { altUnit: string; factor: string; baseUnit: string };
  availableToSell: string;
  isAvailable: boolean;
  safetyStock?: string;
}

export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  categorySlug?: string;
  tint?: string;
  shortDescription: string;
  description: string;
  tags: string[];
  /** Compatibility image: approved featured media URL when present, otherwise the legacy product image. */
  image: string;
  featuredImage?: CatalogMediaImage;
  /** Ordered approved storefront gallery. Private/rejected/archived media never appears here. */
  gallery: CatalogMediaImage[];
  variants: CatalogVariant[];
  anyAvailable: boolean;
  minPriceMinor: number;
  minPriceLabel: string;
}

/** Category chip used by the home and shop pages. */
export interface CategoryView {
  id: string;
  slug: string;
  name: string;
  tint?: string;
  count: number;
}

/** Category row including staff-visible fields. */
export interface CategoryRow extends CategoryView {
  description?: string;
  isActive: boolean;
}

/** Everything the storefront homepage needs, assembled by the service. */
export interface HomeData {
  categories: CategoryView[];
  offers: CatalogProduct[];
  popular: CatalogProduct[];
  trendingNew: CatalogProduct[];
  demoTrack?: {
    reference: string;
    verificationCode?: string;
    lastUpdatedAt: string;
    paymentStatus: string;
    partialRefundDemo: boolean;
  };
}

/** Shop grid page: availability-filtered products + page metadata. */
export type ShopPageData = Paged<CatalogProduct>;

export interface ProductPageData {
  product: CatalogProduct;
  related: CatalogProduct[];
  purchasable: boolean;
}

/** `catalog.by-variants` — resolve products for a set of variant IDs. */
export type ByVariantsResponse = CatalogProduct[];

/* ---------------- staff catalogue admin ---------------- */

export interface AdminVariantRow {
  id: string;
  name: string;
  priceLabel: string;
  priceMinor: number;
  barcode?: string;
  unit: string;
  availableToSell: string;
  isAvailable: boolean;
  purchaseUnit?: { altUnit: string; factor: string };
  safetyStock: string;
  isActive: boolean;
}

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  categoryName?: string;
  categoryId: string;
  isPublished: boolean;
  shortDescription: string;
  image: string;
  variants: AdminVariantRow[];
  anyAvailable: boolean;
}

export interface AdminVariantDetail {
  id: string;
  name: string;
  unit: string;
  unitSize: string;
  priceMinor: number;
  priceLabel: string;
  compareAtPriceMinor?: number;
  barcode?: string;
  purchaseUnit?: { altUnit: string; factor: string; baseUnit: string };
  safetyStock: string;
  isActive: boolean;
  availability: {
    sellablePhysical: string;
    reserved: string;
    availableToSell: string;
    isAvailable: boolean;
  };
  lots: { lotId: string; lotNumber: string; quantity: string; expiryDate?: string; quarantined: boolean; kind: string }[];
}

export interface AdminProductDetail {
  withdrawalEnabled?: boolean;
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  tags: string[];
  isPublished: boolean;
  categoryName?: string;
  image: string;
  variants: AdminVariantDetail[];
  lots: { id: string; lotNumber: string; quantity: string; kind: string; expiryDate?: string; isQuarantined: boolean }[];
  movements: { id: string; delta: string; reason: string; atLabel: string; note?: string; resultingQty: string }[];
}

export interface AdminCategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
  productCount: number;
  availableCount: number;
}

/** Simple acknowledgement returned by catalogue mutation operations. */
export interface DoneResponse {
  done: boolean;
}

/** Naming pattern flags a candidate, not proof of disposable test data. */
export interface CatalogueIntegrityRow {
 variantId:string;productId:string;sku:string;productName:string;variantName:string;
 active:boolean;published:boolean;positiveLots:number;activeClaims:number;unexpiredClaims:number;
 orderLines:number;posReceiptLines:number;purchaseLines:number;transferLines:number;posHoldLines:number;
}
export interface CatalogueIntegrityPage {
 q:string;page:number;pageSize:number;total:number;hasNext:boolean;limitReached:boolean;rows:CatalogueIntegrityRow[];
}

export const catalogueProductSetupSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("add_variant"),sku:z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/).transform(v=>v.toUpperCase()).refine(v=>!/^(UAT|DEMO|TEST)([-_]|$)/i.test(v),"Use a genuine stock-keeping code"),name:z.string().trim().min(1).max(120),unit:z.enum(["piece","pack","bottle","box","bag","kg","litre"]),unitSize:z.string().trim().min(1).max(80),priceMinor:z.number().int().positive().max(1000000000),barcode:z.string().trim().regex(/^[0-9]{8,14}$/).optional(),note:z.string().trim().min(8).max(500)}),
 z.strictObject({action:z.literal("publish"),confirmedCatalogue:z.literal(true),note:z.string().trim().min(8).max(500)}),
 z.strictObject({action:z.literal("withdraw"),expectedPublished:z.literal(true),expectedProductName:z.string().min(1).max(300),expectedVariantIds:z.array(z.string().min(1).max(128)).max(100).refine(v=>new Set(v).size===v.length).transform(v=>[...v].sort()),confirmedWithdrawal:z.literal(true),note:z.string().trim().min(8).max(500)})
]);
export type CatalogueProductSetupInput=z.infer<typeof catalogueProductSetupSchema>;
export type CatalogueProductSetupOutcome={productId:string;published:boolean;variantId?:string};

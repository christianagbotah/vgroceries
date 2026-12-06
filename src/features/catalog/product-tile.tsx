"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { checkedCartAdd } from "@/features/checkout/checked-cart-stock";
import { flyProductToCart } from "@/features/checkout/cart-motion";
import { WishlistButton } from "@/features/catalog/wishlist-button";
import { selectedPurchasableVariant } from "@/features/catalog/selected-purchasable-variant";
import type { CatalogProduct } from "@/services/client";
import { formatMoney } from "@/lib/money";
import { Check, ShoppingCart, Plus } from "lucide-react";

export function ProductTile({ product, priority }: { product: CatalogProduct; priority?: boolean }) {
  const [checking,setChecking]=useState(false);
  const [stockError,setStockError]=useState("");
  const photoRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const available = product.variants.filter((v) => v.isAvailable);
  const [variantId, setVariantId] = useState(available[0]?.id ?? product.variants[0]?.id ?? "");
  const chosen = product.variants.find((v) => v.id === variantId);
  const purchasable = selectedPurchasableVariant(product.variants, variantId);
  const productImage = product.featuredImage?.url ?? product.image;

  const quickAdd = async () => {
    // Do not add a different pack size when the selected SKU becomes unavailable.
    if (!purchasable) return;
    if(checking)return;setChecking(true);setStockError("");
    try {await checkedCartAdd({
      variantId: purchasable.id,
      productId: product.id,
      quantity: "1",
      name: `${product.name} — ${purchasable.name}`,
      image: productImage,
      priceMinor: purchasable.priceMinor,
    });
    flyProductToCart(addRef.current, photoRef.current?.querySelector("img"));
    }catch(e){setStockError(e instanceof Error?e.message:"Unable to verify stock. Try again.");}finally{setChecking(false);}
  };

  return (
    <article className="product-tile group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_4px_15px_rgba(0,0,0,.035)] transition duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-[0_12px_28px_rgba(5,74,49,.10)]">
      <div ref={photoRef} className="product-card-photo relative aspect-[1.18/1] overflow-hidden bg-[#f8f8f4]">
        <Link href={`/products/${product.slug}`} className="absolute inset-0 focus-visible:outline-2" aria-label={`${product.name} — view details`}>
          <Image src={productImage} alt={product.featuredImage?.altText || `${product.name} product photo`} fill unoptimized={Boolean(product.featuredImage)} sizes="(max-width:640px) 50vw, (max-width:1024px) 25vw, 190px" className="object-cover transition-transform duration-300 group-hover:scale-[1.035]" priority={priority} />
        </Link>
        {purchasable?.compareAtPriceMinor ? <span className="absolute left-2 top-2 rounded-full bg-brand-amber px-2 py-1 text-[10px] font-black text-[color:var(--brand-green-deep)] shadow-sm">Offer</span> : null}
        {purchasable ? <WishlistButton
          compact
          className="absolute right-2 top-2"
          item={{ variantId: purchasable.id, productId: product.id, name: `${product.name} — ${purchasable.name}`, image: productImage, priceMinor: purchasable.priceMinor, slug: product.slug }}
        /> : null}
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <Link href={`/products/${product.slug}`} className="line-clamp-2 text-sm font-extrabold leading-snug tracking-[-0.01em] hover:text-primary hover:underline sm:text-[15px]">{product.name}</Link>

        {product.variants.length > 1 && available.length > 0 ? (
          <Select value={variantId} onValueChange={setVariantId} aria-label={`${product.name} variant`}>
            <SelectTrigger className="mt-2 h-11 min-h-11 w-full rounded-lg bg-muted/35 px-2 text-xs shadow-none sm:text-sm" size="sm"><SelectValue placeholder="Choose size" /></SelectTrigger>
            <SelectContent>{product.variants.map((v) => <SelectItem key={v.id} value={v.id} className="min-h-11" disabled={!v.isAvailable}>{v.name} · {v.priceLabel}{v.isAvailable ? "" : " (out of stock)"}</SelectItem>)}</SelectContent>
          </Select>
        ) : (
          <p className="mt-1 truncate text-xs text-muted-foreground">{chosen?.name ?? "Choose an available size"}</p>
        )}

        <div className="mt-auto pt-2">
          {available.length > 0 && !purchasable ? (
            <p role="status" className="mb-2 text-xs font-medium text-amber-800">Selected size unavailable. Choose another available size.</p>
          ) : null}
          {stockError&&<p role="alert" className="mb-2 text-xs text-destructive">{stockError}</p>}
          <div data-product-purchase-row className="product-purchase-row flex items-center justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <p data-product-price className="break-words text-sm font-black leading-tight text-[color:var(--brand-green-deep)] sm:text-base">{chosen?.priceLabel ?? product.minPriceLabel}</p>
              {purchasable?.compareAtPriceMinor ? <p className="mt-0.5 break-words text-[10px] leading-tight text-muted-foreground line-through">{formatMoney(purchasable.compareAtPriceMinor)}</p> : null}
            </div>
            {purchasable ? (
              <Button ref={addRef} size="icon" className="product-quick-add h-11 min-w-11 shrink-0 rounded-lg px-2 text-xs font-bold" onClick={quickAdd} disabled={checking} aria-busy={checking} aria-label={`Add ${product.name} (${purchasable.name}) to cart`}>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true"><Plus className="size-3" /><ShoppingCart className="size-4" /></span>
                <span data-product-add-label className="product-quick-add-label" aria-hidden="true">Add</span>
              </Button>
            ) : (
              <span className="max-w-[48%] shrink-0 text-right text-[11px] font-semibold leading-tight text-muted-foreground" role="status">{available.length ? "Choose size" : "Sold out"}</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function TileCheck() {
  return <Check className="size-4" aria-hidden />;
}

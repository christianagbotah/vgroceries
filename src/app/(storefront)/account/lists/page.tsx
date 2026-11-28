"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { apiOps, ApiError, type CatalogProduct } from "@/services/client";
import { checkedCartAdd, checkedCartAddBatch } from "@/features/checkout/checked-cart-stock";
import { useToast } from "@/hooks/use-toast";
import { LoadingState, ErrorState, EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseMoneyToMinor } from "@/lib/money";
import { formatMoney } from "@/lib/money";
import { Heart, Plus, Repeat2, Sparkles, Trash2, WandSparkles } from "lucide-react";
import { readWishlist, writeWishlist, type WishItem } from "@/features/catalog/wishlist-store";
import { planBudgetAdditions, savedCartAddition } from "@/features/catalog/saved-list-purchase";

export default function AccountListsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState("wishlist");

  // wishlist
  const [wishlist, setWishlist] = useState<WishItem[]>([]);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CatalogProduct[]>([]);
  const [searching, setSearching] = useState(false);

  // repeat
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof apiOps.accountOrders>> | null>(null);

  // budget basket
  const [budget, setBudget] = useState("100");
  const [basket, setBasket] = useState<{ items: { productId: string; variantId: string; label: string; priceMinor: number; available: string }[]; totalMinor: number; note: string } | null>(null);
  const [basketBusy, setBasketBusy] = useState(false);
  const [basketAdding, setBasketAdding] = useState(false);
  const [basketBudgetMinor, setBasketBudgetMinor] = useState<number | null>(null);
  const [wishlistChecking, setWishlistChecking] = useState<string | null>(null);
  const [basketError, setBasketError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  useEffect(() => {
    setWishlist(readWishlist());
    (async () => {
      try {
        setOrders(await apiOps.accountOrders());
      } catch (e) {
        setListError(e instanceof ApiError ? e.message : "Could not load your orders.");
      }
    })();
  }, []);

  const persistWish = (next: WishItem[]) => {
    setWishlist(next);
    writeWishlist(next);
  };

  useEffect(() => {
    let active = true;
    if (!search.trim()) {
      setResults([]);
      setSearching(false);
      return () => { active = false; };
    }
    const t = setTimeout(async () => {
      if (!active) return;
      setSearching(true);
      try {
        const r = await apiOps.products({ query: search.trim(), perPage: 6 });
        if (active) setResults(r.items);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 300);
    return () => { active = false; clearTimeout(t); };
  }, [search]);

  const lastOrder = orders?.find((o) => ["delivered", "collected"].includes(o.fulfilmentStatus)) ?? orders?.[0];

  const addSavedWish = async (wish: WishItem) => {
    if (wishlistChecking) return;
    setWishlistChecking(wish.variantId);
    try {
      const products = await apiOps.byVariants([wish.variantId]);
      const line = savedCartAddition(products, wish.variantId);
      if (!line) {
        toast({ title: "Item unavailable", description: "This saved pack is no longer available. Nothing was added.", variant: "destructive" });
        return;
      }
      await checkedCartAdd(line);
      toast({ title: "Added at current catalogue price", description: line.name });
    } catch(e) {
      toast({ title: "Item could not be added", description: e instanceof Error?e.message:"Nothing was added. Please try again.", variant: "destructive" });
    } finally {
      setWishlistChecking(null);
    }
  };

  const repeatLastOrder = async () => {
    if (!lastOrder) return;
    try {
      const detail = await apiOps.orderStatus(lastOrder.id);
      const products = await apiOps.byVariants(detail.lines.map((l) => l.variantId));
      const additions:NonNullable<ReturnType<typeof savedCartAddition>>[]=[];
      const skipped: string[] = [];
      for (const line of detail.lines) {
        const resolved = savedCartAddition(products, line.variantId, line.quantity);
        if (resolved) {
          additions.push(resolved);
        } else {
          skipped.push(line.productName);
        }
      }
      const {count:added}=await checkedCartAddBatch(additions);
      toast({
        title: `Added ${added} item${added === 1 ? "" : "s"} at current catalogue prices`,
        description: skipped.length ? `Skipped (unavailable or insufficient stock): ${skipped.join(", ")}` : undefined,
      });
    } catch(e) {
      toast({ title: "Could not verify your repeat basket", description: e instanceof Error?e.message+" Nothing was added.":"Nothing was added. Please try again.", variant: "destructive" });
    }
  };

  const generateBasket = async () => {
    const minor = parseMoneyToMinor(budget);
    if (minor === null || minor < 100) {
      setBasketError("Enter a budget of at least ₵1.00.");
      return;
    }
    setBasketError(null);
    setBasketBusy(true);
    setBasket(null);
    setBasketBudgetMinor(null);
    try {
      const suggested = await apiOps.budgetBasket(minor);
      setBasket(suggested);
      setBasketBudgetMinor(minor);
    } catch (e) {
      setBasketError(e instanceof ApiError ? e.message : "Could not build a basket.");
    } finally {
      setBasketBusy(false);
    }
  };

  const addBasketToCart = async () => {
    if (!basket || basketBudgetMinor === null || basketAdding) return;
    setBasketAdding(true);
    setBasketError(null);
    try {
      const products = await apiOps.byVariants(basket.items.map((i) => i.variantId));
      const plan = planBudgetAdditions(basket.items, products, basketBudgetMinor);
      if (!plan.lines.length) {
        setBasketError(`No suggested products could be added within your original ${formatMoney(basketBudgetMinor)} budget. Please generate a new basket.`);
        return;
      }
      const verified=await checkedCartAddBatch(plan.lines,basketBudgetMinor);
      toast({
        title: `Added ${plan.lines.length} item${plan.lines.length === 1 ? "" : "s"} · ${formatMoney(verified.totalMinor)} subtotal`,
        description: plan.skipped.length ? `Skipped: ${plan.skipped.join("; ")}` : "Verified against current catalogue prices and availability.",
      });
      if (plan.skipped.length) setBasketError(`Some items were skipped: ${plan.skipped.join("; ")}`);
    } catch(e) {
      setBasketError(e instanceof Error?e.message+" Nothing was added.":"We could not verify current availability and prices. Nothing was added. Please try again.");
    } finally {
      setBasketAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      {listError ? <ErrorState message={listError} /> : null}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-12 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="wishlist" className="gap-1.5 px-4">
            <Heart className="size-4" aria-hidden /> Wishlist
          </TabsTrigger>
          <TabsTrigger value="repeat" className="gap-1.5 px-4">
            <Repeat2 className="size-4" aria-hidden /> Repeat shopping
          </TabsTrigger>
          <TabsTrigger value="budget" className="gap-1.5 px-4">
            <WandSparkles className="size-4" aria-hidden /> Budget basket
          </TabsTrigger>
        </TabsList>

        {/* wishlist */}
        <TabsContent value="wishlist" className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="wish-search">Add to your wishlist</Label>
            <Input
              id="wish-search"
              type="search"
              className="h-11"
              placeholder="Search groceries to save…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {searching ? <p className="text-sm text-muted-foreground">Searching…</p> : null}
            {results.length ? (
              <ul className="divide-y rounded-xl border bg-card">
                {results.map((p) => {
                  const v = p.variants.find((x) => x.isAvailable) ?? p.variants[0];
                  if (!v) return null;
                  const inList = wishlist.some((w) => w.variantId === v.id);
                  return (
                    <li key={p.id} className="flex items-center gap-3 p-3 text-sm">
                      <span className="relative size-10 shrink-0 overflow-hidden rounded bg-muted" aria-hidden>
                        <Image src={p.image} alt="" fill sizes="40px" className="object-cover" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {p.name} <span className="text-muted-foreground">— {v.name}</span>
                      </span>
                      <Button
                        size="sm"
                        variant={inList ? "outline" : "secondary"}
                        className="h-9"
                        disabled={!v.isAvailable || inList}
                        onClick={() =>
                          persistWish([
                            ...wishlist,
                            { variantId: v.id, productId: p.id, name: `${p.name} — ${v.name}`, image: p.image, priceMinor: v.priceMinor, slug: p.slug },
                          ])
                        }
                      >
                        <Plus className="size-4" aria-hidden /> {inList ? "Saved" : "Save"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          {wishlist.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="Your wishlist is empty"
              description="Search above to save items for later — you will only ever see items that are available."
            />
          ) : (
            <ul className="space-y-2" aria-label="Saved wishlist items; prices and stock are checked when adding">
              {wishlist.map((w) => (
                <li key={w.variantId} className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm">
                  <Link href={`/products/${w.slug}`} className="relative size-12 shrink-0 overflow-hidden rounded bg-muted" aria-hidden>
                    <Image src={w.image} alt="" fill sizes="48px" className="object-cover" />
                  </Link>
                  <Link href={`/products/${w.slug}`} className="min-w-0 flex-1 truncate font-medium hover:underline focus-visible:underline">
                    {w.name}
                  </Link>
                  <span className="tabular-nums text-xs text-muted-foreground" title="Saved price only; rechecked before adding">Saved {formatMoney(w.priceMinor)}</span>
                  <Button
                    size="sm"
                    className="h-9"
                    disabled={wishlistChecking !== null}
                    aria-label={`Check current stock and add ${w.name} to cart`}
                    onClick={() => void addSavedWish(w)}
                  >
                    {wishlistChecking === w.variantId ? "Checking…" : "Add"}
                  </Button>
                  <Button size="icon" variant="ghost" className="size-9" aria-label={`Remove ${w.name} from wishlist`} onClick={() => persistWish(wishlist.filter((x) => x.variantId !== w.variantId))}>
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* repeat */}
        <TabsContent value="repeat" className="mt-4 space-y-4">
          {orders === null ? (
            <LoadingState rows={2} label="Loading orders" />
          ) : !lastOrder ? (
            <EmptyState title="No orders to repeat yet" description="Place an order first, then repeat it in one click." action={{ label: "Start shopping", href: "/shop" }} />
          ) : (
            <div className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">Repeat {lastOrder.reference}</p>
                  <p className="text-sm text-muted-foreground">
                    {lastOrder.createdAtLabel} UTC · {lastOrder.lineCount} lines · {lastOrder.totalLabel}
                  </p>
                </div>
                <Button className="h-11" onClick={repeatLastOrder}>
                  <Repeat2 className="size-4" aria-hidden /> Add available items to cart
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Items that sold out since that order are skipped and reported — availability is
                re-checked before anything is added.
              </p>
            </div>
          )}
        </TabsContent>

        {/* budget basket */}
        <TabsContent value="budget" className="mt-4 space-y-4">
          <div className="space-y-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="budget-input">Shopping budget (₵)</Label>
                <Input id="budget-input" className="h-11 w-32" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
              </div>
              <Button className="h-11" onClick={generateBasket} disabled={basketBusy}>
                <Sparkles className="size-4" aria-hidden /> {basketBusy ? "Building…" : "Suggest a basket"}
              </Button>
            </div>
            {basketError ? <p role="alert" className="text-sm text-destructive">{basketError}</p> : null}
            <p className="text-xs text-muted-foreground">
              Deterministic demo suggestion from the current catalogue and stock. Nothing is added
              automatically — review the basket first.
            </p>
          </div>

          {basket ? (
            <div className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  Suggested basket · {formatMoney(basket.totalMinor)}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    ({basket.items.length} items, prioritising staples)
                  </span>
                </p>
                <Button variant="outline" className="h-11" onClick={addBasketToCart} disabled={!basket.items.length || basketAdding || basketBudgetMinor === null}>
                  <Plus className="size-4" aria-hidden /> {basketAdding ? "Checking prices…" : "Add basket to cart"}
                </Button>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {basket.items.map((item) => (
                  <li key={item.variantId} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 p-2.5 text-sm">
                    <span className="min-w-0 truncate">{item.label}</span>
                    <span className="tabular-nums font-medium">{formatMoney(item.priceMinor)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">{basket.note} Prices and availability are checked again before adding. The budget covers item subtotal, not delivery or any applicable tax.</p>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}

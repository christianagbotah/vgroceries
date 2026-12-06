import Link from "next/link";
import {ArrowRight,Package,Search,ShoppingBag,Store} from "lucide-react";
import {Button} from "@/components/ui/button";
import {ProductTile} from "@/features/catalog/product-tile";
import {getCategories,getShopData,getPublicBusinessIdentity} from "@/services/server-data";

export async function GeneralCommerceHome(){
 const [identity,categories,catalogue]=await Promise.all([getPublicBusinessIdentity(),getCategories(),getShopData({sort:"popular",page:1,perPage:12})]);
 return <div data-storefront-template="general-commerce-001" className="mx-auto max-w-[1500px] space-y-8 px-3 pb-12 pt-4 sm:px-4">
  <section className="grid overflow-hidden rounded-2xl bg-[color:var(--brand-green-deep)] text-white lg:grid-cols-[1.25fr_1fr]">
   <div className="space-y-5 p-6 sm:p-10">
    <p className="text-xs font-semibold uppercase tracking-widest text-white/80">Discover our catalogue</p>
    <h1 className="break-words text-4xl font-black leading-tight sm:text-5xl">{identity.businessName}</h1>
    <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">Find the products you need, explore current availability and follow your orders from one place.</p>
    <div className="flex flex-wrap gap-3"><Button asChild variant="secondary" className="min-h-11"><Link href="/shop">Shop products <ArrowRight className="size-4"/></Link></Button><Button asChild variant="outline" className="min-h-11 border-white/50 bg-transparent text-white hover:bg-white/15 hover:text-white"><Link href="/track">Track an order</Link></Button></div>
   </div>
   <div className="grid grid-cols-2 gap-3 bg-white/5 p-5 sm:p-8">
    {[{icon:Search,title:"Discover",copy:"Browse the merchant's catalogue."},{icon:ShoppingBag,title:"Shop",copy:"Choose products and quantities."},{icon:Package,title:"Track",copy:"Follow your order progress."},{icon:Store,title:"Collect or deliver",copy:"See available options at checkout."}].map(({icon:Icon,title,copy})=><div key={title} className="rounded-xl border border-white/15 bg-white/10 p-4"><Icon aria-hidden className="mb-3 size-6"/><h2 className="font-bold">{title}</h2><p className="mt-1 text-xs text-white/80">{copy}</p></div>)}
   </div>
  </section>
  {categories.length>0&&<section aria-labelledby="general-categories"><div className="mb-3 flex items-center justify-between gap-2"><h2 id="general-categories" className="text-xl font-bold sm:text-2xl">Shop by category</h2><Link href="/categories" className="text-sm font-semibold text-primary">All categories</Link></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{categories.slice(0,12).map(category=><Link key={category.id} href={"/shop?category="+encodeURIComponent(category.slug)} className="min-w-0 rounded-xl border bg-card p-4 hover:border-primary"><Package aria-hidden className="mb-2 size-6 text-primary"/><p className="break-words font-semibold">{category.name}</p><p className="text-xs text-muted-foreground">{category.count} available</p></Link>)}</div></section>}
  <section aria-labelledby="general-products"><div className="mb-3 flex items-center justify-between gap-2"><h2 id="general-products" className="text-xl font-bold sm:text-2xl">Available products</h2><Link href="/shop" className="text-sm font-semibold text-primary">View all</Link></div>{catalogue.items.length?<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{catalogue.items.map((p,i)=><ProductTile key={p.id} product={p} priority={i<4}/>)}</div>:<div className="rounded-xl border bg-card p-6 text-center text-muted-foreground">Products will appear when this store adds available stock.</div>}</section>
 </div>;
}

import {isGeneralCommerceStorefront} from "@/features/business/storefront-template";
import {getCategories} from "@/services/server-data";
import { getPublicBusinessIdentity } from "@/services/server-data";
import { BusinessIdentityProvider } from "@/features/business/business-identity";
import { Suspense } from "react";
import { StorefrontFooter, StorefrontHeader, StorefrontMobileNav } from "@/components/layout/storefront-shell";
import { BasketPeekDock } from "@/features/checkout/basket-peek";
import { AiChatLauncher } from "@/components/layout/ai-chat-launcher";

function HeaderFallback() {
  return <div className="h-[148px] border-b bg-white lg:h-[114px]" aria-hidden />;
}

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const identity=await getPublicBusinessIdentity();
  const general=isGeneralCommerceStorefront();
  const categories=general?await getCategories().catch(()=>[]):[];
  const navigation=categories.map(c=>({slug:c.slug,label:c.name}));
  return (
    <BusinessIdentityProvider identity={identity}>
    <div className="flex min-h-screen flex-col pb-16 md:pb-0 [--storefront-sticky-height:7.5rem] md:[--storefront-sticky-height:4.75rem]">
      <Suspense fallback={<HeaderFallback />}>
        <StorefrontHeader general={general} categories={navigation}/>
      </Suspense>
      <main id="main" className="flex-1">
        {children}
      </main>
      <StorefrontFooter general={general} categories={navigation}/>
      <StorefrontMobileNav general={general}/>
      <BasketPeekDock />
      {!general&&<AiChatLauncher />}
    </div>
    </BusinessIdentityProvider>
  );
}

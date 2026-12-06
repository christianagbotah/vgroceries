import { getPublicBusinessIdentity } from "@/services/server-data";
import { configuredMerchantOrigin, merchantMetadata } from "@/features/business/merchant-metadata";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const legacyMetadata: Metadata = {
  metadataBase: new URL("https://portal.varietygroceries.com"),
  title: {
    default: "Variety Groceries — Fresh groceries for Ghanaian homes",
    template: "%s · Variety Groceries",
  },
  description:
    "Shop fresh produce, grains, household essentials and more from Variety Groceries. Delivery across Accra and in-store collection.",
  keywords: ["groceries", "Ghana", "Accra", "online grocery", "Variety Groceries", "delivery", "collection"],
  applicationName: "Variety Groceries",
  icons: {
    icon: "/brand/variety-mark.svg",
    shortcut: "/brand/variety-mark.svg",
    apple: "/brand/variety-mark.svg",
  },
  openGraph: {
    title: "Variety Groceries",
    description: "Fresh groceries for Ghanaian homes — delivery and collection.",
    siteName: "Variety Groceries",
    type: "website",
    url: "https://portal.varietygroceries.com/",
    images: [{
      url: "https://varietygroceries.com/social-preview-20261204-v2.jpg",
      width: 1200,
      height: 630,
      alt: "Variety Groceries official gold logo — fresh groceries for Ghanaian homes",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Variety Groceries",
    description: "Fresh groceries for Ghanaian homes — delivery and collection.",
    images: [{ url: "https://varietygroceries.com/social-preview-20261204-v2.jpg", alt: "Variety Groceries official gold logo" }],
  },
};

export async function generateMetadata():Promise<Metadata>{
 const origin=configuredMerchantOrigin(process.env.ICOMMERCEPLUX_TENANT_HOSTNAME);
 const identity=await getPublicBusinessIdentity();
 // Preserve original merchant metadata during a legacy API outage; never
 // inherit it for an explicitly provisioned SaaS installation.
 if(!origin&&identity.businessName==="Storefront"&&!identity.logoDataUrl)return legacyMetadata;
 return merchantMetadata(identity,origin,legacyMetadata);
}
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2d5a3d",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const identity=await getPublicBusinessIdentity();
  const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();
  const adsenseEnabled = Boolean(adsenseClient && /^ca-pub-\d{16}$/.test(adsenseClient));

  return (
    <html lang="en-GH" suppressHydrationWarning>
      <head>
        {adsenseEnabled ? (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
            crossOrigin="anonymous"
          />
        ) : null}
      </head>
      <body data-merchant-palette={identity.palette} className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}

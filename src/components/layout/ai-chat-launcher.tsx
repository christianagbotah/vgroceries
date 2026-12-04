"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Sparkles } from "lucide-react";

/** Persistent entry point to the catalogue-grounded shopping assistant. */
export function AiChatLauncher() {
  const pathname = usePathname();

  if (pathname === "/assistant" || pathname.startsWith("/assistant/")) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-end px-4 md:bottom-6 md:px-6">
      <Link
        href="/assistant"
        data-testid="ai-chat-launcher"
        aria-label="Open Variety Groceries shopping assistant"
        className="pointer-events-auto inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-[color:var(--brand-green-deep)] px-5 text-sm font-bold text-white shadow-[0_10px_32px_rgba(8,61,42,0.28)] transition hover:-translate-y-0.5 hover:bg-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-amber/70"
      >
        <span className="relative grid size-6 place-items-center" aria-hidden="true">
          <MessageCircle className="size-5" />
          <Sparkles className="absolute -right-1 -top-1 size-3 text-brand-amber" />
        </span>
        AI Chat
      </Link>
    </div>
  );
}

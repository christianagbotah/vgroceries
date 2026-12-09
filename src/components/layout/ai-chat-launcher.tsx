"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Sparkles, ArrowUpRight, ChevronDown } from "lucide-react";
import { AssistantExperience } from "@/features/ai/assistant-experience";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Compact, accessible storefront launcher for the catalogue-grounded assistant. */
export function AiChatLauncher() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);

  if (pathname === "/assistant" || pathname.startsWith("/assistant/")) return null;

  return (
    <>
      <div
        data-testid="ai-chat-launcher-wrap"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-[45] flex justify-end px-4 md:bottom-6 md:px-6"
      >
        <div
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-[color:var(--brand-green-deep)] p-1.5 text-white shadow-[0_12px_34px_rgba(8,61,42,0.30)] transition-[padding,box-shadow] duration-200"
          // Keep the expanded launcher stable while the pointer moves across
          // its animated controls. Collapse is an explicit user action.
          onMouseEnter={() => setExpanded(true)}
        >
          <button
            type="button"
            data-testid="ai-chat-launcher"
            aria-label={expanded ? "Shopping assistant launcher" : "Expand shopping assistant launcher"}
            aria-expanded={expanded}
            aria-controls="ai-chat-launcher-actions"
            onClick={() => setExpanded(true)}
            className="grid size-11 shrink-0 place-items-center rounded-full text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-amber focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--brand-green-deep)]"
          >
            <span className="relative grid size-6 place-items-center" aria-hidden="true">
              <MessageCircle className="size-5" />
              <Sparkles className="absolute -right-1 -top-1 size-3 text-brand-amber" />
            </span>
          </button>
          <div
            id="ai-chat-launcher-actions"
            data-testid="ai-chat-launcher-actions"
            className={`grid overflow-hidden transition-all duration-200 ease-out ${expanded ? "grid-cols-[1fr_auto_auto] gap-2 pr-2 opacity-100" : "grid-cols-[0fr_0fr_0fr] gap-0 pr-0 opacity-0"}`}
            aria-hidden={!expanded}
          >
            <span className={`self-center whitespace-nowrap text-sm font-semibold transition-all duration-200 ${expanded ? "max-w-36 translate-x-0" : "max-w-0 -translate-x-1 overflow-hidden"}`}>
              Ask Variety
            </span>
            <button
              type="button"
              tabIndex={expanded ? 0 : -1}
              onClick={() => setOpen(true)}
              data-testid="ai-chat-open"
              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-sm font-bold text-[color:var(--brand-green-deep)] shadow-sm transition hover:bg-[#f5f4ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-amber"
            >
              Open chat <ArrowUpRight className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              tabIndex={expanded ? 0 : -1}
              onClick={(event) => {
                setExpanded(false);
                const wrap = event.currentTarget.closest("[data-testid='ai-chat-launcher-wrap']");
                const launcher = wrap?.querySelector("[data-testid='ai-chat-launcher']") as HTMLButtonElement | null;
                launcher?.focus();
              }}
              aria-label="Collapse shopping assistant launcher"
              data-testid="ai-chat-collapse"
              className="grid size-10 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-amber"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-testid="ai-chat-dialog"
          onClickCapture={(event) => {
            if ((event.target as HTMLElement).closest("a[href]")) setOpen(false);
          }}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border-white/70 bg-[#fffefa] p-0 shadow-2xl sm:max-h-[min(88dvh,820px)] sm:w-[calc(100vw-3rem)]"
        >
          <DialogHeader className="shrink-0 border-b border-[#e8e8df] bg-white px-5 py-4 pr-14 text-left sm:px-6">
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[color:var(--brand-green-deep)]">
              <span className="grid size-8 place-items-center rounded-full bg-[color:var(--brand-green-deep)] text-white">
                <Sparkles className="size-4" aria-hidden="true" />
              </span>
              Variety shopping assistant
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              Find groceries by meal, ingredient or budget. Suggestions are checked against catalogue availability.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            <AssistantExperience compact />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

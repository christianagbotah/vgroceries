"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, MessageSquareText, ShieldCheck } from "lucide-react";
import {
  AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription,
  AlertDialogCancel, AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Tone = "info" | "success" | "warning" | "danger";
export type AppDialogOptions = {
  title: string;
  description: string;
  tone?: Tone;
  confirmLabel?: string;
  cancelLabel?: string;
};
type PromptOptions = AppDialogOptions & {
  fieldLabel: string;
  initialValue?: string;
  required?: boolean;
  maxLength?: number;
};
type Request = {
  kind: "confirmation" | "notice" | "text";
  options: PromptOptions | AppDialogOptions;
  scope: string;
  opener: HTMLElement | null;
  resolve: (value: boolean | string | null) => void;
};
const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: AlertTriangle };
const colors = {
  info: "bg-primary/10 text-primary",
  success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  danger: "bg-destructive/10 text-destructive",
};

/**
 * Component-owned dialog service. Only one pending request per owner.
 * Dismissal, owner unmount or a change of entity scope cancels the request.
 * No native browser fallback and no automatic acceptance.
 */
export function useAppDialog(scope = "") {
  const [request, setRequest] = useState<Request | null>(null);
  const pending = useRef<Request | null>(null);
  const [previousScope, setPreviousScope] = useState(scope);
  if (previousScope !== scope) {
    setPreviousScope(scope);
    setRequest(null);
  }
  useEffect(() => () => {
    const item = pending.current;
    pending.current = null;
    item?.resolve(null);
  }, [scope]);

  function open(kind: Request["kind"], options: Request["options"]) {
    if (pending.current) return Promise.resolve(null);
    return new Promise<boolean | string | null>((resolve) => {
      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const item = { kind, options, scope, opener, resolve };
      pending.current = item;
      setRequest(item);
    });
  }

  function settle(item: Request, value: boolean | string | null) {
    if (pending.current !== item) return;
    pending.current = null;
    setRequest(null);
    item.resolve(item.scope === scope ? value : null);
  }

  return {
    askConfirmation: async (options: AppDialogOptions) => (await open("confirmation", options)) === true,
    showNotice: async (options: AppDialogOptions) => { await open("notice", options); },
    requestText: async (options: PromptOptions) => {
      const value = await open("text", options);
      return typeof value === "string" ? value : null;
    },
    dialog: request?.scope === scope
      ? <AppDialog request={request} settle={(value) => settle(request, value)} />
      : null,
  };
}

function AppDialog({ request, settle }: { request: Request; settle: (value: boolean | string | null) => void }) {
  const { kind, options, opener } = request;
  const tone = options.tone ?? "info";
  const Icon = kind === "text" ? MessageSquareText : tone === "info" && kind === "confirmation" ? ShieldCheck : icons[tone];
  const prompt = kind === "text" ? options as PromptOptions : null;
  const [value, setValue] = useState(prompt?.initialValue ?? "");
  const fieldId = useId();
  const maxLength = prompt?.maxLength ?? 500;
  const valid = !prompt || (value.length <= maxLength && (!prompt.required || value.trim().length > 0));
  return <AlertDialog open onOpenChange={(open) => { if (!open) settle(null); }}>
    <AlertDialogContent
      data-app-dialog={kind}
      className="max-h-[calc(100dvh-2rem)] sm:max-w-md overflow-y-auto rounded-2xl p-5 sm:p-6 motion-reduce:animate-none motion-reduce:transition-none"
      onCloseAutoFocus={(event) => { event.preventDefault(); if (opener?.isConnected) opener.focus(); }}
    >
      <div className="flex items-start gap-3">
        <div className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${colors[tone]}`}><Icon className="size-6" aria-hidden /></div>
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <AlertDialogTitle className="break-words text-lg leading-tight">{options.title}</AlertDialogTitle>
          <AlertDialogDescription className="break-words text-sm leading-relaxed">{options.description}</AlertDialogDescription>
        </div>
      </div>
      {prompt && <div className="space-y-2">
        <Label htmlFor={fieldId}>{prompt.fieldLabel}</Label>
        <Input id={fieldId} value={value} maxLength={maxLength} onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (valid) settle(value); } }}
          className="h-11" />
      </div>}
      <AlertDialogFooter className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {kind === "notice"
          ? <AlertDialogCancel className="min-h-12 h-auto sm:col-span-2" onClick={() => settle(true)}>{options.confirmLabel ?? "OK"}</AlertDialogCancel>
          : <>
            <AlertDialogCancel className="min-h-12 h-auto">{options.cancelLabel ?? "Cancel"}</AlertDialogCancel>
            <Button type="button" className="min-h-12 h-auto whitespace-normal" variant={tone === "danger" ? "destructive" : "default"}
              disabled={!valid} onClick={() => settle(prompt ? value : true)}>{options.confirmLabel ?? (prompt ? "Save" : "Confirm")}</Button>
          </>}
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

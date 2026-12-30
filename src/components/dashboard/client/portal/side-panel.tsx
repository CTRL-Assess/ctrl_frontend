"use client";

import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { type Unsaved, useBackCheck, useLeaveCheck } from "@/components/dashboard/client/portal/leave-check";
import { quickIconButton } from "@/components/dashboard/brief/candidate-quick-look";
import { SheetOverlay } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** Slides in from the right, with the page behind it dark. */
export function SidePanel({ title, about, status, onClose, busy = false, keep = false, unsaved, returnTo, foot, children }: {
  title: ReactNode;
  about?: ReactNode;
  /** A pill or two under the name. */
  status?: ReactNode;
  onClose: () => void;
  /** Saving, so it can't be closed. */
  busy?: boolean;
  /** A stray click beside it doesn't close it. */
  keep?: boolean;
  /** What they'd lose by closing it. They're asked first. */
  unsaved?: Unsaved | null;
  /** The id of what opened it. */
  returnTo?: string;
  /** Stays in sight at the bottom. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const { check, dialog } = useLeaveCheck(unsaved);
  // While it's saving, Back does nothing, like the close button.
  useBackCheck(Boolean(unsaved), (go) => { if (!busy) check(go); });
  return (
    <>
    <Dialog.Root open onOpenChange={(open) => !open && !busy && check(onClose)}>
      <Dialog.Portal>
        <SheetOverlay className="print:hidden" />
        <Dialog.Content
          {...(about ? {} : { "aria-describedby": undefined })}
          onInteractOutside={(event) => { if (keep) event.preventDefault(); }}
          onCloseAutoFocus={(event) => {
            if (!returnTo) return;
            event.preventDefault();
            document.getElementById(returnTo)?.focus();
          }}
          className="ctrl-slide fixed inset-y-0 right-0 z-50 flex w-[29rem] max-w-full flex-col border-l border-border bg-card text-card-foreground shadow-[0_0_3rem_rgb(0_0_0/0.16)] focus:outline-none print:hidden"
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border py-4 pl-5 pr-3 sm:pl-6">
            <div className="min-w-0 pt-1">
              <Dialog.Title className="break-words text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{title}</Dialog.Title>
              {about ? <Dialog.Description className="mt-1 break-words text-[0.9375rem] text-muted-foreground">{about}</Dialog.Description> : null}
              {status ? <div className="mt-3 flex flex-wrap items-center gap-2">{status}</div> : null}
            </div>
            <Dialog.Close className={cn(quickIconButton, "shrink-0")} aria-label="Close"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
          </div>
          <div className="ctrl-swap min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
          {foot ? <div className="shrink-0 border-t border-border px-5 py-4 sm:px-6">{foot}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {dialog}
    </>
  );
}

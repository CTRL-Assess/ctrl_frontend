"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * A question that has to be answered, safe to open over a side panel. The
 * shared AlertDialog isn't: it uses another version of the same library, so
 * the panel takes a click in it for a click outside, and closes.
 */
export function AskDialog({ title, about, busy, onClose, children, actions }: {
  title: string;
  about: string;
  /** Saving, so it can't be closed. */
  busy: boolean;
  onClose: () => void;
  children?: ReactNode;
  /** The way out first, then what it does. */
  actions: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        role="alertdialog"
        onInteractOutside={(event) => event.preventDefault()}
        className="max-h-[calc(100dvh-1.5rem)] max-w-[30rem] gap-5 overflow-y-auto rounded-xl bg-card max-sm:w-[calc(100%-1.5rem)] sm:rounded-xl [&>button]:hidden"
      >
        <div>
          <DialogTitle className="break-words text-[1.25rem] leading-tight">{title}</DialogTitle>
          <DialogDescription className="mt-2 text-[0.9375rem] leading-6">{about}</DialogDescription>
        </div>
        {children}
        <div className="flex flex-wrap justify-end gap-2.5">{actions}</div>
      </DialogContent>
    </Dialog>
  );
}

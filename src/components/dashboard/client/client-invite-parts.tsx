"use client";

import { Button } from "@/components/ui/button";

/** Shown once, after an invitation is sent: the link can't be read again later. */
export function InviteLink({ url }: { url: string }) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
      <p role="status" className="text-sm font-semibold text-foreground">
        Invitation sent
      </p>
      <p className="break-all font-mono text-xs text-foreground">{url}</p>
      <Button
        type="button"
        variant="outline"
        className="h-11 rounded-md sm:h-9"
        onClick={() => void navigator.clipboard.writeText(url)}
      >
        Copy invite link
      </Button>
      <p className="text-xs text-muted-foreground">
        If the email is slow to arrive, send them this link yourself. Copy it now, because it
        can&apos;t be shown again.
      </p>
    </div>
  );
}

/** One person would put candidates forward and decide on them, so the owner has to agree. */
export function BothRolesAlert({
  title,
  allowText,
  refuseText,
  action,
  canAllow,
  busy,
  onAllow,
}: {
  title: string;
  allowText: string;
  refuseText: string;
  action: string;
  canAllow: boolean;
  busy: boolean;
  onAllow: () => void;
}) {
  return (
    <div
      role="alert"
      className="space-y-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"
    >
      <p className="break-words">
        <strong className="font-semibold">{title}</strong> {canAllow ? allowText : refuseText}
      </p>
      {canAllow ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-11 w-full whitespace-normal rounded-md"
          onClick={onAllow}
          disabled={busy}
        >
          {action}
        </Button>
      ) : null}
    </div>
  );
}

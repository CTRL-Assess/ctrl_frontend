"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";
import { fetchSessionAccessMaterial } from "@/lib/copy-share-links";
type PendingInvite = {
  id: string;
  email: string;
  inviteStatus: "invited" | "registered" | "started";
  candidateCode?: string;
  accessToken?: string;
};

type CandidateEmailInvitesPanelProps = {
  show: "email" | "slips";
  /** The pop-up has its own heading. */
  inPopup?: boolean;
  sessionId: string;
  deliveryMode: "In-person" | "Remote";
  candidateCount: number;
  candidateLimit: number;
  pendingInvites?: PendingInvite[];
  disabled?: boolean;
  disabledReason?: string;
  onInvitesSent?: () => void | Promise<void>;
};

type OfflineSheetMaterial = {
  accessCode: string;
  joinUrl: string;
  copyCount: number;
};

const RESEND_BUTTON_LOCK_MS = 15 * 1000;
const MAX_OFFLINE_COPIES = 100;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printOfflineSheets(material: OfflineSheetMaterial) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;

  const accessCode = escapeHtml(material.accessCode);
  const joinUrl = escapeHtml(material.joinUrl);
  const cardsHtml = Array.from({ length: material.copyCount }, (_, index) => `
      <div class="card">
        <div class="logo">CTRL ASSESSMENT PLATFORM</div>
        <div class="title">Candidate access slip</div>
        <div class="slip-number">Slip ${index + 1} of ${material.copyCount}</div>
        <div class="field">
          <span class="label">Access code:</span>
          <span class="value">${accessCode}</span>
        </div>
        <div class="field">
          <span class="label">Join page:</span>
          <span class="value url">${joinUrl}</span>
        </div>
        <div class="instructions">
          1. Open <strong>/join</strong> (or the join link above).<br>
          2. Enter the access code to create your account and start.
        </div>
      </div>
    `).join("");

  printWindow.document.write(`
      <html>
        <head>
          <title>CTRL - Print access slips</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              margin: 0;
              padding: 20px;
              background: #fff;
              color: #000;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 20px;
            }
            .card {
              border: 2px dashed #ccc;
              border-radius: 8px;
              padding: 20px;
              box-sizing: border-box;
              page-break-inside: avoid;
            }
            .logo {
              font-size: 10px;
              font-weight: bold;
              letter-spacing: 1px;
              color: #555;
              margin-bottom: 5px;
            }
            .title {
              font-size: 16px;
              font-weight: bold;
              margin-bottom: 8px;
              border-bottom: 1px solid #eee;
              padding-bottom: 5px;
            }
            .slip-number {
              font-size: 11px;
              color: #777;
              margin-bottom: 12px;
            }
            .field {
              margin-bottom: 10px;
              font-size: 14px;
            }
            .label {
              font-weight: bold;
              color: #333;
              margin-right: 5px;
            }
            .value {
              font-family: monospace;
              background: #f5f5f5;
              padding: 2px 6px;
              border-radius: 4px;
              font-size: 15px;
              word-break: break-all;
            }
            .value.url {
              font-size: 12px;
            }
            .instructions {
              font-size: 11px;
              color: #666;
              margin-top: 15px;
              line-height: 1.4;
            }
            @media print {
              body { padding: 0; }
              .card { border-color: #000; }
            }
          </style>
        </head>
        <body>
          <div class="grid">
            ${cardsHtml}
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
  printWindow.document.close();
}

export function CandidateEmailInvitesPanel({
  show,
  inPopup = false,
  sessionId,
  deliveryMode,
  candidateCount,
  candidateLimit,
  pendingInvites = [],
  disabled = false,
  disabledReason,
  onInvitesSent,
}: CandidateEmailInvitesPanelProps) {
  const supportsOfflineSheets = deliveryMode === "In-person";
  const [inviteEmailInput, setInviteEmailInput] = useState("");
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [isSendingInvites, setIsSendingInvites] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [lockedResendInviteIds, setLockedResendInviteIds] = useState<Record<string, true>>({});
  const resendUnlockTimeoutsRef = useRef<Record<string, number>>({});

  const [offlineCount, setOfflineCount] = useState<number>(1);
  const [isPreparingOffline, setIsPreparingOffline] = useState(false);
  const [offlineMaterial, setOfflineMaterial] = useState<OfflineSheetMaterial | null>(null);

  const remainingSeats = Math.max(0, candidateLimit - candidateCount);
  const maxBatchSize = Math.max(0, Math.min(25, remainingSeats));
  const maxOfflineCopies = Math.max(
    1,
    Math.min(MAX_OFFLINE_COPIES, remainingSeats || MAX_OFFLINE_COPIES)
  );
  const trimmedInviteInput = inviteEmailInput.trim();
  const canQueueMore = !disabled && remainingSeats > 0 && inviteEmails.length < maxBatchSize;

  useEffect(() => {
    setOfflineCount((current) => Math.min(Math.max(1, current), maxOfflineCopies));
  }, [maxOfflineCopies]);

  useEffect(() => {
    const timeouts = resendUnlockTimeoutsRef.current;
    return () => {
      Object.values(timeouts).forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, []);

  const parseInviteEmails = (raw: string) =>
    raw
      .split(/[\s,;]+/)
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));

  const addInviteEmails = (raw: string) => {
    if (!canQueueMore) {
      setInviteError(
        disabled
          ? disabledReason || "You can't send invites for this session."
          : remainingSeats === 0
            ? "This session is full."
            : "That's the most you can send at once. Send these first."
      );
      return;
    }

    const parsed = parseInviteEmails(raw);
    if (parsed.length === 0) {
      setInviteError("Enter an email address, such as name@company.com.");
      return;
    }

    setInviteError(null);
    setInviteFeedback(null);
    setInviteEmails((current) => {
      const seen = new Set(current);
      const next = [...current];
      for (const email of parsed) {
        if (seen.has(email) || next.length >= maxBatchSize) continue;
        seen.add(email);
        next.push(email);
      }
      return next;
    });
    setInviteEmailInput("");
  };

  const removeQueuedInvite = (email: string) => {
    setInviteEmails((current) => current.filter((value) => value !== email));
    setInviteError(null);
  };

  const sendCandidateInvites = async () => {
    // Whatever is still in the box counts too, so nobody has to press Add first.
    const typed = parseInviteEmails(inviteEmailInput);
    if (inviteEmailInput.trim() && typed.length === 0) {
      setInviteError("Enter an email address, such as name@company.com.");
      return;
    }
    const emails = Array.from(new Set([...inviteEmails, ...typed]));
    if (emails.length === 0 || disabled) return;
    if (emails.length > maxBatchSize) {
      setInviteError(`You can invite up to ${maxBatchSize} ${maxBatchSize === 1 ? "person" : "people"} at a time here.`);
      return;
    }

    setIsSendingInvites(true);
    setInviteFeedback(null);
    setInviteError(null);

    try {
      const result = await HiringManagerPortalClientService.inviteCandidatesToSession(
        sessionId,
        emails
      );
      const sentCount = result.sent.length;
      const failedCount = result.failed.length;
      const verb = result.queued ? "Added" : "Sent";
      const deliveryNote = result.queued
        ? " They can take a few minutes. If one doesn't arrive, ask them to check their spam folder."
        : "";
      if (sentCount === 0) {
        setInviteError(
          failedCount > 0
            ? result.failed.join(" · ")
            : "We couldn't send the invites."
        );
        return;
      }
      setInviteFeedback(
        failedCount > 0
          ? `${verb} ${sentCount} invite${sentCount === 1 ? "" : "s"}. ${failedCount} failed: ${result.failed.join(" · ")}.${deliveryNote}`
          : `${verb} ${sentCount} invite${sentCount === 1 ? "" : "s"}.${deliveryNote}`
      );
      setInviteEmails([]);
      setInviteEmailInput("");
      await onInvitesSent?.();
    } catch (error) {
      setInviteError(
        error instanceof Error ? error.message : "We couldn't send the invites."
      );
    } finally {
      setIsSendingInvites(false);
    }
  };

  const resendCandidateInvite = async (invite: PendingInvite) => {
    if (disabled || resendingInviteId) return;
    if (lockedResendInviteIds[invite.id]) return;

    setResendingInviteId(invite.id);
    setInviteFeedback(null);
    setInviteError(null);

    try {
      await HiringManagerPortalClientService.resendCandidateInvite(invite.id);
      setLockedResendInviteIds((current) => ({ ...current, [invite.id]: true }));
      window.clearTimeout(resendUnlockTimeoutsRef.current[invite.id]);
      resendUnlockTimeoutsRef.current[invite.id] = window.setTimeout(() => {
        setLockedResendInviteIds((current) => {
          const next = { ...current };
          delete next[invite.id];
          return next;
        });
        delete resendUnlockTimeoutsRef.current[invite.id];
      }, RESEND_BUTTON_LOCK_MS);
      setInviteFeedback(
        `Another invite is on its way to ${invite.email}.`
      );
      await onInvitesSent?.();
    } catch (error) {
      setInviteError(
        error instanceof Error ? error.message : "We couldn't resend the invite."
      );
    } finally {
      setResendingInviteId(null);
    }
  };

  const prepareOfflineSheets = async () => {
    if (!supportsOfflineSheets || offlineCount < 1 || disabled) return;
    setIsPreparingOffline(true);
    setInviteFeedback(null);
    setInviteError(null);

    try {
      const material = await fetchSessionAccessMaterial(sessionId);
      const prepared: OfflineSheetMaterial = {
        accessCode: material.accessCode,
        joinUrl: material.joinUrl,
        copyCount: offlineCount,
      };
      setOfflineMaterial(prepared);
      setInviteFeedback(
        `${offlineCount} slip${offlineCount === 1 ? " is" : "s are"} ready to print.`
      );
    } catch (error) {
      setOfflineMaterial(null);
      setInviteError(
        error instanceof Error ? error.message : "We couldn't make the slips."
      );
    } finally {
      setIsPreparingOffline(false);
    }
  };

  const messages = (
    <div aria-live="polite">
      {inviteFeedback ? <p className="mt-4 text-success">{inviteFeedback}</p> : null}
      {inviteError ? <p className="mt-4 text-destructive">{inviteError}</p> : null}
    </div>
  );
  const field = "h-11 text-[1rem]";
  const label = "text-[1rem] font-semibold";
  const button = "min-h-10 px-4";

  if (show === "slips") {
    return (
      <BriefCard aria-labelledby="slips">
        <BriefCardTitle id="slips">Print slips to hand out</BriefCardTitle>
        <p className="mt-2 text-muted-foreground">
          {disabledReason ?? "Every slip is the same: the join link and this session's access code."}
        </p>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <div className="ctrl-field space-y-2">
            <Label htmlFor="slip-count" className={label}>How many</Label>
            <Input
              id="slip-count"
              type="number"
              min={1}
              max={maxOfflineCopies}
              value={offlineCount}
              onChange={(event) =>
                setOfflineCount(Math.min(maxOfflineCopies, Math.max(1, Number(event.target.value) || 1)))
              }
              disabled={disabled || isPreparingOffline}
              className={`${field} w-40`}
            />
          </div>
          <Button type="button" className={button} onClick={() => void prepareOfflineSheets()} disabled={disabled || isPreparingOffline}>
            {isPreparingOffline ? "Making…" : "Make slips"}
          </Button>
        </div>
        {messages}
        {offlineMaterial ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-5 rounded-[0.625rem] border border-dashed border-input p-5">
            <div className="min-w-0">
              <p className="text-muted-foreground">
                {offlineMaterial.copyCount} {offlineMaterial.copyCount === 1 ? "slip" : "slips"} with this code
              </p>
              {/* Shown on purpose: they asked for the slips while signed in. */}
              <p className="text-[1.5rem] font-semibold">{offlineMaterial.accessCode}</p>
              <p className="break-all text-[0.9375rem] text-muted-foreground">{offlineMaterial.joinUrl}</p>
            </div>
            <Button type="button" className={button} onClick={() => printOfflineSheets(offlineMaterial)}>Print slips</Button>
          </div>
        ) : null}
      </BriefCard>
    );
  }

  return (
    <div className="space-y-5">
      <BriefCard aria-labelledby="invite">
        <BriefCardTitle id="invite" className={inPopup ? "sr-only" : undefined}>Invite people by email</BriefCardTitle>
        <p className={inPopup ? "text-muted-foreground" : "mt-2 text-muted-foreground"}>
          {disabledReason ?? (remainingSeats > 0
            ? `${remainingSeats} ${remainingSeats === 1 ? "place" : "places"} left. Put a comma between addresses.`
            : "This session is full.")}
        </p>
        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            void sendCandidateInvites();
          }}
        >
          <div className="ctrl-field">
          <Label htmlFor="invite-emails" className={label}>Email addresses</Label>
          <Input
            id="invite-emails"
            placeholder="ana@example.com, ben@example.com"
            // Several addresses go in one box, so the browser can't check it.
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={inviteEmailInput}
            onChange={(event) => {
              setInviteEmailInput(event.target.value);
              if (inviteError) setInviteError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "," && trimmedInviteInput) {
                event.preventDefault();
                addInviteEmails(inviteEmailInput);
              }
            }}
            disabled={disabled || remainingSeats === 0}
            aria-invalid={Boolean(inviteError)}
            className={`${field} mt-2`}
          />
          </div>
          {inviteEmails.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Emails to invite">
              {inviteEmails.map((email) => (
                <li key={email} className="flex min-h-11 items-center gap-1 rounded-md bg-muted pl-3">
                  <span className="break-all">{email}</span>
                  <button
                    type="button"
                    onClick={() => removeQueuedInvite(email)}
                    className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Remove ${email} from the list`}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            type="submit"
            className={`${button} mt-4`}
            disabled={disabled || isSendingInvites || remainingSeats === 0 || (inviteEmails.length === 0 && !trimmedInviteInput)}
          >
            {isSendingInvites ? "Sending invites…" : inviteEmails.length > 1 ? "Send invites" : "Send invite"}
          </Button>
          {messages}
        </form>
      </BriefCard>

      {pendingInvites.length > 0 ? (
        <BriefCard aria-labelledby="waiting">
          <BriefCardTitle id="waiting">Waiting to join</BriefCardTitle>
          <ul className="mt-3 divide-y divide-border">
            {pendingInvites.map((invite) => {
              const isLocked = Boolean(lockedResendInviteIds[invite.id]);
              return (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-4 last:pb-0">
                  <div className="min-w-0">
                    <p className="break-all font-semibold">{invite.email || "No email address"}</p>
                    <p className="text-muted-foreground">
                      {invite.inviteStatus === "invited" ? "Invited, not joined yet" : "Joined"}
                    </p>
                  </div>
                  {invite.email ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-12 px-5"
                      onClick={() => void resendCandidateInvite(invite)}
                      disabled={disabled || Boolean(resendingInviteId) || isLocked}
                      aria-label={`Send ${invite.email} another invite`}
                    >
                      {resendingInviteId === invite.id ? "Sending…" : isLocked ? "Sent" : "Send again"}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </BriefCard>
      ) : null}
    </div>
  );
}

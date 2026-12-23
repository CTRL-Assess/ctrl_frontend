"use client";

import { useEffect, useState } from "react";
import { CheckCircle, Loader2, Mail, Send } from "lucide-react";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  fillRejectionMessage,
  MAX_REJECTION_RECIPIENTS,
  type RejectionEmailResult,
} from "@/lib/hiring-manager/rejection-message";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

export type RejectedCandidate = {
  id: string;
  name: string;
  campaign: string;
  role: string;
};

const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

/** Mount this to open it, so each time starts with a fresh message. */
export function RejectionEmailPanel({
  candidates,
  initialIds,
  onClose,
  onSent,
}: {
  /** Everyone rejected who hasn't been told yet. */
  candidates: RejectedCandidate[];
  initialIds: string[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [selectedIds, setSelectedIds] = useState(initialIds);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RejectionEmailResult | null>(null);

  useEffect(() => {
    let closed = false;
    HiringManagerPortalClientService.getRejectionEmailTemplate()
      .then((template) => {
        if (closed) return;
        setSubject(template.subject);
        setBody(template.body);
      })
      .catch(() => {
        if (!closed) setError("The usual message couldn't be loaded. You can write your own.");
      })
      .finally(() => {
        if (!closed) setLoading(false);
      });
    return () => {
      closed = true;
    };
  }, []);

  // The list refreshes while this is open, so someone may have dropped out.
  const selected = candidates.filter(({ id }) => selectedIds.includes(id));
  const tooMany = selected.length > MAX_REJECTION_RECIPIENTS;
  const ready = selected.length > 0 && !tooMany && subject.trim() && body.trim();
  const preview = selected[0] && fillRejectionMessage({ subject, body }, selected[0]);

  async function send() {
    setSending(true);
    setError(null);
    try {
      setResult(
        await HiringManagerPortalClientService.sendRejectionEmails({
          assignmentIds: selected.map(({ id }) => id),
          subject,
          body,
        }),
      );
      onSent();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "The emails could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return (
    <PortalSidePanel
      open
      onOpenChange={(open) => !open && !sending && onClose()}
      icon={result ? CheckCircle : Mail}
      title={result ? "Done" : "Tell rejected candidates"}
      description={result ? undefined : "They haven't been told yet. You can change anything in this message."}
      footer={
        result ? (
          <div className="flex justify-end">
            <Button className="min-h-11" onClick={onClose}>Close</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="min-h-11" onClick={onClose} disabled={sending}>Cancel</Button>
            <Button className="min-h-11 gap-2" onClick={() => void send()} disabled={!ready || loading || sending}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {sending ? "Sending…" : `Email ${people(selected.length)}`}
            </Button>
          </div>
        )
      }
    >
      {result ? (
        <div role="status" className="space-y-2 text-sm text-foreground">
          <p>
            {result.sent.length > 0
              ? `Emails are on their way to ${people(result.sent.length)}.`
              : "Nobody was emailed."}
          </p>
          {result.skipped.length > 0 && (
            <p className="text-muted-foreground">
              {people(result.skipped.length)} skipped, because they had already been told or are no longer rejected.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <fieldset disabled={sending}>
            <legend className="text-sm font-medium text-foreground">Who to email</legend>
            {candidates.length > 1 && (
              <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 border-b border-border text-sm font-medium">
                <Checkbox
                  checked={selected.length === candidates.length ? true : selected.length > 0 ? "indeterminate" : false}
                  onCheckedChange={(checked) => setSelectedIds(checked === true ? candidates.map(({ id }) => id) : [])}
                />
                Select all {candidates.length}
              </label>
            )}
            <ul className="max-h-60 overflow-y-auto">
              {candidates.map((candidate) => (
                <li key={candidate.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm">
                    <Checkbox
                      checked={selectedIds.includes(candidate.id)}
                      onCheckedChange={(checked) =>
                        setSelectedIds((ids) =>
                          checked === true ? [...ids, candidate.id] : ids.filter((id) => id !== candidate.id),
                        )
                      }
                    />
                    <span className="min-w-0">
                      <span className="block break-words font-medium text-foreground">{candidate.name}</span>
                      <span className="block break-words text-xs text-muted-foreground">{candidate.campaign}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {tooMany && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                You can email up to {MAX_REJECTION_RECIPIENTS} people at a time.
              </p>
            )}
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="rejection-subject">Subject</Label>
            <Input id="rejection-subject" maxLength={300} value={subject} onChange={(event) => setSubject(event.target.value)} disabled={loading || sending} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rejection-body">Message</Label>
            <Textarea id="rejection-body" aria-describedby="rejection-fields" rows={11} maxLength={5000} className="resize-y" value={body} onChange={(event) => setBody(event.target.value)} disabled={loading || sending} />
            <p id="rejection-fields" className="text-xs text-muted-foreground">
              [Name], [Campaign] and [Role] are filled in for each person.
            </p>
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {preview && preview.body.trim() && (
            <section aria-label="Preview" className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-medium text-foreground">What {selected[0]!.name} will read</h3>
              <div className="space-y-3 rounded-md bg-muted/40 p-4 text-sm text-foreground">
                <p className="break-words font-semibold">{preview.subject}</p>
                <p className="whitespace-pre-wrap break-words">{preview.body}</p>
              </div>
            </section>
          )}
        </div>
      )}
    </PortalSidePanel>
  );
}

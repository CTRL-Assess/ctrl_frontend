"use client";

import { useEffect, useState } from "react";
import { Loader2, Mail, Send } from "lucide-react";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  fillRejectionMessage,
  MAX_REJECTION_RECIPIENTS,
} from "@/lib/hiring-manager/rejection-message";
import { toast } from "@/hooks/use-toast";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

export type RejectedCandidate = {
  id: string;
  name: string;
  campaign: string;
  role: string;
  /** When their assessment started. */
  date: string;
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
      const { sent, skipped } = await HiringManagerPortalClientService.sendRejectionEmails({
        assignmentIds: selected.map(({ id }) => id),
        subject,
        body,
      });
      onSent();
      const why = "They've already been told, or they're no longer rejected.";
      if (sent.length === 0) {
        setError(`Nobody was emailed. ${why}`);
        return;
      }
      toast({
        title: `Emails are on their way to ${people(sent.length)}.`,
        ...(skipped.length > 0 ? { description: `${people(skipped.length)} skipped. ${why}` } : {}),
      });
      onClose();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "We couldn't send the emails.");
    } finally {
      setSending(false);
    }
  }

  return (
    <PortalSidePanel
      open
      onOpenChange={(open) => !open && !sending && onClose()}
      icon={Mail}
      title="Tell rejected candidates"
      description="Change anything you like before you send it."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="min-h-11" onClick={onClose} disabled={sending}>Cancel</Button>
          <Button className="min-h-11 gap-2" onClick={() => void send()} disabled={!ready || loading || sending}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {sending ? "Sending…" : `Email ${people(selected.length)}`}
          </Button>
        </div>
      }
    >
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

        <div className="ctrl-field space-y-2">
          <Label htmlFor="rejection-subject">Subject</Label>
          <Input id="rejection-subject" placeholder=" " maxLength={300} value={subject} onChange={(event) => setSubject(event.target.value)} disabled={loading || sending} />
        </div>
        <div className="space-y-2">
          <div className="ctrl-field space-y-2">
          <Label htmlFor="rejection-body">Message</Label>
          <Textarea id="rejection-body" placeholder=" " aria-describedby="rejection-fields" rows={11} maxLength={5000} className="resize-y" value={body} onChange={(event) => setBody(event.target.value)} disabled={loading || sending} />
          </div>
          <p id="rejection-fields" className="text-xs text-muted-foreground">
            We fill in [Name], [Role] and [Date] for each person. The date is when their assessment started.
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
    </PortalSidePanel>
  );
}

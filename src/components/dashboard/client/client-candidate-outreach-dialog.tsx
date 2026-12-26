"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CheckCircle, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  ClientOutreachTemplateKey,
  ClientOutreachTemplates,
  ClientSharedCandidate,
} from "@/types/client-portal";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";

const TEMPLATE_OPTIONS: Array<{ key: ClientOutreachTemplateKey; label: string }> = [
  { key: "inperson", label: "Invite to an in-person interview" },
  { key: "phone", label: "Arrange a phone call" },
  { key: "not_proceeding", label: "Not proceeding" },
];

type ClientCandidateOutreachDialogProps = {
  candidate: ClientSharedCandidate;
  /** What to start from when it opens. */
  firstTemplate: ClientOutreachTemplateKey;
  children: ReactNode;
};

export function ClientCandidateOutreachDialog({
  candidate,
  firstTemplate,
  children,
}: ClientCandidateOutreachDialogProps) {
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<ClientOutreachTemplates | null>(null);
  const [templateKey, setTemplateKey] = useState<ClientOutreachTemplateKey>(firstTemplate);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const applyTemplate = useCallback(
    (key: ClientOutreachTemplateKey, source: ClientOutreachTemplates) => {
      setTemplateKey(key);
      setSubject(source[key].subject);
      setBody(source[key].body);
    },
    []
  );

  const resetState = useCallback(() => {
    setTemplates(null);
    setSubject("");
    setBody("");
    setLoadingTemplates(false);
    setSending(false);
    setSuccess(false);
    setError("");
  }, []);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoadingTemplates(true);
    setError("");

    void fetch(
      `/api/client/shared-candidates/${encodeURIComponent(candidate.documentId)}/message-templates`
    )
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as {
          data?: ClientOutreachTemplates;
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error || "We couldn't load the templates");
        }
        if (cancelled) return;
        const loaded = payload.data ?? {
          inperson: { subject: "", body: "" },
          phone: { subject: "", body: "" },
          not_proceeding: { subject: "", body: "" },
        };
        setTemplates(loaded);
        applyTemplate(firstTemplate, loaded);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "We couldn't load the templates");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, candidate.documentId, firstTemplate, applyTemplate]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setTimeout(resetState, 200);
    }
  };

  const handleTemplateChange = (key: ClientOutreachTemplateKey) => {
    if (!templates) return;
    applyTemplate(key, templates);
  };

  const handleSend = async () => {
    if (!subject.trim() || !body.trim()) {
      setError("Add a subject and a message.");
      return;
    }

    setSending(true);
    setError("");

    try {
      const response = await fetch(
        `/api/client/shared-candidates/${encodeURIComponent(candidate.documentId)}/message`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: subject.trim(),
            body: body.trim(),
            templateKey,
          }),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { sent?: string[]; failed?: string[] };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "We couldn't send the message");
      }

      if ((payload.data?.sent ?? []).length === 0) {
        throw new Error("The message wasn't delivered. Check the candidate's email address.");
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the message");
    } finally {
      setSending(false);
    }
  };

  return (
    <PortalSidePanel
      open={open}
      onOpenChange={handleOpenChange}
      trigger={children}
      eyebrow="Message a candidate"
      title={success ? "Message sent" : "Send message"}
      description={
        success
          ? `Your email to ${candidate.candidateName} has been sent.`
          : `Email ${candidate.candidateName} about ${candidate.campaignName}. You can edit the subject and message before sending.`
      }
      icon={success ? CheckCircle : Send}
      width="md"
    >
        {success ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle className="h-10 w-10 text-success" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">
                Their reply will come to your email address.
              </p>
              <Button className="rounded-md" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
            </div>
        ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor={`template-${candidate.documentId}`}>Template</Label>
                <Select
                  value={templateKey}
                  onValueChange={(value) =>
                    handleTemplateChange(value as ClientOutreachTemplateKey)
                  }
                  disabled={loadingTemplates || sending || !templates}
                >
                  <SelectTrigger id={`template-${candidate.documentId}`} className="rounded-md">
                    <SelectValue placeholder="Choose a template" />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_OPTIONS.map((option) => (
                      <SelectItem key={option.key} value={option.key}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor={`subject-${candidate.documentId}`}>Subject</Label>
                <Input
                  id={`subject-${candidate.documentId}`}
                  maxLength={200}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  disabled={loadingTemplates || sending}
                  className="rounded-md"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`body-${candidate.documentId}`}>Message</Label>
                <Textarea
                  id={`body-${candidate.documentId}`}
                  maxLength={10000}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  disabled={loadingTemplates || sending}
                  rows={8}
                  className="resize-y rounded-md"
                />
              </div>

              {loadingTemplates ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading templates…
                </p>
              ) : null}

              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  className="rounded-md"
                  onClick={() => handleOpenChange(false)}
                  disabled={sending}
                >
                  Cancel
                </Button>
                <Button
                  className="gap-2 rounded-md font-semibold"
                  onClick={() => void handleSend()}
                  disabled={loadingTemplates || sending || !candidate.candidateEmail}
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                  Send email
                </Button>
              </div>

              {!candidate.candidateEmail ? (
                <p className="text-xs text-muted-foreground">
                  We don&apos;t have an email address for this candidate.
                </p>
              ) : null}
            </div>
        )}
    </PortalSidePanel>
  );
}

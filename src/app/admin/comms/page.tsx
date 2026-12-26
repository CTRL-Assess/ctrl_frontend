"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Mail, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useAdminResource } from "@/lib/admin-resource-cache";
import {
  ADMIN_BROADCAST_AUDIENCE_OPTIONS,
  ADMIN_BROADCAST_CONTRACT_TIER_OPTIONS,
  ADMIN_BROADCAST_PREFILLS,
  ADMIN_BROADCAST_TEMPLATE_OPTIONS,
  resolveBroadcastRequestBody,
  type AdminBroadcastAudienceMode,
  type AdminBroadcastContractTier,
  type AdminBroadcastTemplateKey,
} from "@/lib/admin-comms-templates";
import {
  AdminAlert,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
} from "@/components/admin/admin-portal-ui";
import { portalInputClass, portalLabelClass } from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";

type AdminClientOption = {
  id: string;
  name: string;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function previewBodyHtml(body: string) {
  const trimmed = body.trim();
  if (!trimmed) return "";

  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => {
      const lines = paragraph.split("\n").map((line) => escapeHtml(line)).join("<br>");
      return `<p style="margin:0 0 12px;line-height:1.6;">${lines}</p>`;
    })
    .join("");
}

export default function AdminCommsPage() {
  const [audienceMode, setAudienceMode] = useState<AdminBroadcastAudienceMode>("staff");
  const [contractTiers, setContractTiers] = useState<AdminBroadcastContractTier[]>([
    "essential",
    "professional",
    "founder",
  ]);
  const [clientDocumentId, setClientDocumentId] = useState("");
  const [email, setEmail] = useState("");
  const [templateKey, setTemplateKey] = useState<AdminBroadcastTemplateKey>("maintenance");
  const [subject, setSubject] = useState(ADMIN_BROADCAST_PREFILLS.maintenance.subject);
  const [body, setBody] = useState(ADMIN_BROADCAST_PREFILLS.maintenance.body);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [exceedsBatchLimit, setExceedsBatchLimit] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [audienceCounts, setAudienceCounts] = useState<
    Partial<Record<AdminBroadcastAudienceMode, number>>
  >({});
  const [tierCounts, setTierCounts] = useState<
    Partial<Record<AdminBroadcastContractTier, number>>
  >({});
  const [personalizedPreview, setPersonalizedPreview] = useState(false);
  const [samplePreview, setSamplePreview] = useState<{
    clientName: string;
    endDate: string;
    renewalPrice: string;
    recipientEmail: string;
  } | null>(null);

  const { data: clients } = useAdminResource<AdminClientOption[]>(
    "admin:clients:list",
    "/api/admin/clients",
    []
  );

  useEffect(() => {
    let cancelled = false;

    const countFor = async (
      payload: ReturnType<typeof resolveBroadcastRequestBody>,
    ): Promise<number | null> => {
      const response = await fetch("/api/admin/comms/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) return null;
      return typeof result.data?.recipientCount === "number"
        ? result.data.recipientCount
        : 0;
    };

    const loadOptionCounts = async () => {
      const modes: AdminBroadcastAudienceMode[] = [
        "staff",
        "all",
        "candidate",
        "hiring_manager",
        "clients",
      ];
      const next: Partial<Record<AdminBroadcastAudienceMode, number>> = {};
      await Promise.all(
        modes.map(async (mode) => {
          const count = await countFor(
            resolveBroadcastRequestBody({
              audienceMode: mode,
              role: "client",
              clientDocumentId: "",
              email: "",
              subject: "count",
              body: "count",
              templateKey: "custom",
              contractTiers: ["essential", "professional", "founder"],
            }),
          );
          if (count !== null) next[mode] = count;
        }),
      );

      const nextTiers: Partial<Record<AdminBroadcastContractTier, number>> = {};
      await Promise.all(
        ADMIN_BROADCAST_CONTRACT_TIER_OPTIONS.map(async (option) => {
          const count = await countFor(
            resolveBroadcastRequestBody({
              audienceMode: "clients",
              role: "client",
              clientDocumentId: "",
              email: "",
              subject: "count",
              body: "count",
              templateKey: "custom",
              contractTiers: [option.value],
            }),
          );
          if (count !== null) nextTiers[option.value] = count;
        }),
      );

      if (!cancelled) {
        setAudienceCounts(next);
        setTierCounts(nextTiers);
      }
    };

    void loadOptionCounts();
    return () => {
      cancelled = true;
    };
  }, []);

  const audienceHint = useMemo(
    () => ADMIN_BROADCAST_AUDIENCE_OPTIONS.find((option) => option.value === audienceMode)?.description ?? "",
    [audienceMode]
  );

  const previewPayload = useMemo(
    () =>
      resolveBroadcastRequestBody({
        audienceMode,
        role: "client",
        clientDocumentId,
        email,
        subject,
        body,
        templateKey,
        contractTiers,
      }),
    [audienceMode, clientDocumentId, contractTiers, email, subject, body, templateKey]
  );

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError(null);

      try {
        if (previewPayload.audience === "client" && !previewPayload.clientDocumentId) {
          if (!cancelled) {
            setRecipientCount(null);
            setExceedsBatchLimit(false);
            setPreviewError("Choose a client to see who will get this.");
          }
          return;
        }
        if (previewPayload.audience === "user" && !previewPayload.email) {
          if (!cancelled) {
            setRecipientCount(null);
            setExceedsBatchLimit(false);
            setPreviewError("Enter an email address to see who will get this.");
          }
          return;
        }
        if (previewPayload.audience === "clients" && !previewPayload.contractTiers?.length) {
          if (!cancelled) {
            setRecipientCount(null);
            setExceedsBatchLimit(false);
            setPreviewError("Choose at least one contract type.");
          }
          return;
        }

        const response = await fetch("/api/admin/comms/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(previewPayload),
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error ?? "We couldn't work out who will get this");
        }

        if (!cancelled) {
          setRecipientCount(result.data?.recipientCount ?? 0);
          setExceedsBatchLimit(Boolean(result.data?.exceedsBatchLimit));
          setPersonalizedPreview(Boolean(result.data?.personalized));
          setSamplePreview(result.data?.samplePreview ?? null);
          setPreviewError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setRecipientCount(null);
          setExceedsBatchLimit(false);
          setPersonalizedPreview(false);
          setSamplePreview(null);
          setPreviewError(err instanceof Error ? err.message : "We couldn't work out who will get this");
        }
      } finally {
        if (!cancelled) {
          setPreviewLoading(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [previewPayload]);

  const applyTemplate = (nextKey: AdminBroadcastTemplateKey) => {
    setTemplateKey(nextKey);
    const prefill = ADMIN_BROADCAST_PREFILLS[nextKey];
    if (nextKey !== "custom") {
      setSubject(prefill.subject);
      setBody(prefill.body);
    }
  };

  const toggleContractTier = (tier: AdminBroadcastContractTier, checked: boolean) => {
    setContractTiers((current) => {
      if (checked) {
        return current.includes(tier) ? current : [...current, tier];
      }
      return current.filter((value) => value !== tier);
    });
  };

  const handleSend = async () => {
    setSending(true);
    setError(null);

    try {
      const payload = resolveBroadcastRequestBody({
        audienceMode,
        role: "client",
        clientDocumentId,
        email,
        subject,
        body,
        templateKey,
        contractTiers,
      });

      if (payload.audience === "client" && !payload.clientDocumentId) {
        throw new Error("Choose a client");
      }
      if (payload.audience === "user" && !payload.email) {
        throw new Error("Enter an email address");
      }
      if (payload.audience === "clients" && !payload.contractTiers?.length) {
        throw new Error("Choose at least one contract type");
      }
      if (!payload.subject.trim() && templateKey === "custom") {
        throw new Error("Add a subject");
      }
      if (!payload.body.trim() && templateKey === "custom") {
        throw new Error("Write a message");
      }
      if (exceedsBatchLimit) {
        throw new Error("That's too many people for one email. Choose a smaller group and try again.");
      }

      const response = await fetch("/api/admin/comms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "We couldn't send the email");
      }

      const sentCount = result.data?.sentCount ?? 0;
      const failedCount = result.data?.failedCount ?? 0;
      toast({
        title: failedCount > 0 ? "Some emails weren't sent" : "Email sent",
        description:
          failedCount > 0
            ? `${sentCount} sent, ${failedCount} failed.`
            : `Sent to ${sentCount} ${sentCount === 1 ? "person" : "people"}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "We couldn't send the email";
      setError(message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Email users"
        description="Send an announcement to a group of users. You won't get a copy yourself. To email one person, choose Single email."
        action={
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" />
            Up to 500 people at a time
          </div>
        }
      />

      {error ? <AdminAlert>{error}</AdminAlert> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <AdminPanel>
          <AdminSectionHeader title="Write your email" description="Choose who it's for, then write it or start from a template." />

          <div className="grid gap-5">
            <div className="grid gap-2">
              <Label className={portalLabelClass}>Who it&apos;s for</Label>
              <Select
                value={audienceMode}
                onValueChange={(value) => setAudienceMode(value as AdminBroadcastAudienceMode)}
              >
                <SelectTrigger className={portalInputClass}>
                  <SelectValue placeholder="Choose who it's for" />
                </SelectTrigger>
                <SelectContent>
                  {ADMIN_BROADCAST_AUDIENCE_OPTIONS.map((option) => {
                    const count = audienceCounts[option.value];
                    return (
                      <SelectItem key={option.value} value={option.value}>
                        <span className="flex w-full items-center justify-between gap-6">
                          <span>{option.label}</span>
                          {typeof count === "number" ? (
                            <span className="tabular-nums text-muted-foreground">
                              {count}
                            </span>
                          ) : null}
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {audienceHint ? <p className="text-xs text-muted-foreground">{audienceHint}</p> : null}
            </div>

            {audienceMode === "clients" ? (
              <div className="grid gap-2">
                <Label className={portalLabelClass}>Contract types</Label>
                <div className="grid gap-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                  {ADMIN_BROADCAST_CONTRACT_TIER_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-3 text-sm text-foreground"
                    >
                      <Checkbox
                        checked={contractTiers.includes(option.value)}
                        onCheckedChange={(checked) =>
                          toggleContractTier(option.value, checked === true)
                        }
                      />
                      <span>
                        {option.label}
                        {typeof tierCounts[option.value] === "number" ? (
                          <span className="ml-2 tabular-nums text-muted-foreground">
                            {tierCounts[option.value]}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Goes to client contacts with a current contract of these types, including
                  contracts they haven&apos;t paid for yet.
                </p>
              </div>
            ) : null}

            {audienceMode === "client" ? (
              <div className="grid gap-2">
                <Label className={portalLabelClass}>Client organisation</Label>
                <Select value={clientDocumentId} onValueChange={setClientDocumentId}>
                  <SelectTrigger className={portalInputClass}>
                    <SelectValue placeholder="Choose a client" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {audienceMode === "user" ? (
              <div className="grid gap-2">
                <Label htmlFor="comms-email" className={portalLabelClass}>
                  Email address
                </Label>
                <Input
                  id="comms-email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  className={portalInputClass}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="user@example.com"
                />
              </div>
            ) : null}

            <div className="rounded-lg border border-border/60 bg-muted/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Users className="h-4 w-4 text-muted-foreground" />
                {previewLoading ? (
                  <span className="text-muted-foreground">Counting people…</span>
                ) : recipientCount !== null ? (
                  <span>
                    <span className="font-semibold">{recipientCount}</span>{" "}
                    {recipientCount === 1 ? "person" : "people"} will get this email
                    {personalizedPreview ? ", with their own end date and renewal price" : ""}
                  </span>
                ) : (
                  <span className="text-muted-foreground">We can&apos;t tell how many people will get this</span>
                )}
              </div>
              {previewError ? (
                <p className="mt-1 text-xs text-destructive">{previewError}</p>
              ) : exceedsBatchLimit ? (
                <p className="mt-1 text-xs text-destructive">
                  You can email up to 500 people at once. Choose a smaller group.
                </p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label className={portalLabelClass}>Template</Label>
              <Select value={templateKey} onValueChange={(value) => applyTemplate(value as AdminBroadcastTemplateKey)}>
                <SelectTrigger className={portalInputClass}>
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {ADMIN_BROADCAST_TEMPLATE_OPTIONS.map((option) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {templateKey === "renewal-price-increase" ? (
                <p className="text-xs text-muted-foreground">
                  Keep {"{endDate}"} and {"{renewalPrice}"} in the message. Each person sees
                  their own contract end date and the current renewal price for their contract.
                </p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="comms-subject" className={portalLabelClass}>
                Subject
              </Label>
              <Input
                id="comms-subject"
                maxLength={200}
                className={portalInputClass}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Email subject"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="comms-body" className={portalLabelClass}>
                Message
              </Label>
              <Textarea
                id="comms-body"
                maxLength={10000}
                className={cn(portalInputClass, "min-h-[220px]")}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write your message…"
              />
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => void handleSend()}
                disabled={
                  sending ||
                  previewLoading ||
                  exceedsBatchLimit ||
                  recipientCount === null ||
                  recipientCount === 0
                }
              >
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Send email
              </Button>
            </div>
          </div>
        </AdminPanel>

        <AdminPanel>
          <AdminSectionHeader title="Preview" description="Roughly how the email will look." />
          {samplePreview ? (
            <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">Example for one person</p>
              <p>{samplePreview.clientName} · {samplePreview.recipientEmail}</p>
              <p>
                {"{endDate}"} → {samplePreview.endDate} · {"{renewalPrice}"} → {samplePreview.renewalPrice}
              </p>
            </div>
          ) : null}
          <div className="rounded-lg border bg-muted/20 p-4">
            <p className="mb-3 text-sm font-semibold text-foreground">
              {subject.trim() || "Your subject"}
            </p>
            <div
              className="text-sm text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: previewBodyHtml(body) || "<p>Nothing written yet.</p>" }}
            />
          </div>
        </AdminPanel>
      </div>
    </div>
  );
}

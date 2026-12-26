"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail } from "lucide-react";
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
import { invalidateAdminResource } from "@/lib/admin-resource-cache";
import { AdminAlert, AdminPageHeader, AdminPanel, AdminSectionHeader } from "@/components/admin/admin-portal-ui";
import { portalIconWrapLgClass, portalInputClass, portalLabelClass } from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import { ContractTier } from "@/types";

type CreatedClientResponse = {
  client?: {
    id: string;
    name: string;
    seatsAllowed: number;
  };
  accessCode?: {
    documentId?: string;
    code: string;
    expiresAt: string;
  };
};


const CONTRACT_TIERS: Record<
  ContractTier,
  { label: string; minimumSeats: number; description: string }
> = {
  essential: {
    label: "Essential",
    minimumSeats: 1,
    description: "1 hiring manager seat, core assessments and in-person sessions",
  },
  professional: {
    label: "Professional",
    minimumSeats: 3,
    description: "3 hiring manager seats, core assessments, and in-person, remote and hybrid sessions",
  },
  founder: {
    label: "Founder",
    minimumSeats: 3,
    description: "3 hiring manager seats, remote and hybrid sessions, and 33% off upgrades",
  },
};

export default function CreateClientPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    legalName: "",
    primaryContactName: "",
    primaryContactEmail: "",
    primaryContactPhone: "",
    officeAddress: "",
    city: "",
    state: "",
    zipCode: "",
    timeZone: "Europe/London",
    contractTier: "professional" as ContractTier,
    seatCount: "3",
    notes: "",
    issueAccessCode: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedClientResponse | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const [activationSent, setActivationSent] = useState(false);
  const [sendingActivation, setSendingActivation] = useState(false);

  const seatCount = CONTRACT_TIERS[form.contractTier].minimumSeats;

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateContractTier = (tier: ContractTier) => {
    setForm((current) => ({
      ...current,
      contractTier: tier,
    }));
  };

  const submit = async () => {
    setError(null);
    setCreated(null);

    if (!form.name.trim()) {
      setError("Enter the client organisation's name.");
      return;
    }
    if (!Number.isInteger(seatCount) || seatCount < 1) {
      setError("Add at least 1 hiring manager seat.");
      return;
    }
    const tierMinimumSeats = CONTRACT_TIERS[form.contractTier].minimumSeats;
    if (seatCount < tierMinimumSeats) {
      setError(`${CONTRACT_TIERS[form.contractTier].label} contracts need at least ${tierMinimumSeats} hiring manager seats.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/clients/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          legalName: form.legalName,
          primaryContactName: form.primaryContactName,
          primaryContactEmail: form.primaryContactEmail,
          primaryContactPhone: form.primaryContactPhone,
          officeAddress: form.officeAddress,
          city: form.city,
          state: form.state,
          zipCode: form.zipCode,
          timeZone: form.timeZone,
          contract: {
            tier: form.contractTier,
            seatCount,
            notes: form.notes,
          },
          issueAccessCode: form.issueAccessCode,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || "We couldn't create the client");
      }

      setCreated(body.data ?? null);
      setInviteEmail(form.primaryContactEmail.trim().toLowerCase());
      setInviteSent(false);
      setActivationSent(false);
      invalidateAdminResource("admin:clients");
      invalidateAdminResource("admin:overview");
      invalidateAdminResource("admin:upgrades");

      const clientId = body.data?.client?.id;
      if (clientId) {
        setSendingActivation(true);
        try {
          const activationResponse = await fetch(
            `/api/admin/billing/send-activation/${encodeURIComponent(clientId)}`,
            { method: "POST" }
          );
          if (activationResponse.ok) {
            setActivationSent(true);
          }
        } catch {
          // Non-blocking — admin can resend from client detail
        } finally {
          setSendingActivation(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't create the client");
    } finally {
      setIsSubmitting(false);
    }
  };

  const sendClientInvite = async () => {
    if (!created?.client?.id || !inviteEmail.trim()) return;
    setSendingInvite(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/clients/${encodeURIComponent(created.client.id)}/send-invite`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: inviteEmail.trim().toLowerCase(),
            accessCodeDocumentId: created.accessCode?.documentId,
          }),
        }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || "We couldn't send the client invite");
      }
      setInviteSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the client invite");
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Add client"
        description="Add the organisation, its main contact and a contract. You can create a registration code too."
        notice={
          error ? (
            <AdminAlert>{error}</AdminAlert>
          ) : created ? (
            <AdminAlert tone="info">
              <div className="flex items-start gap-3">
                <span className={portalIconWrapLgClass}>
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-3 flex-1">
                  <p className="font-semibold">{created.client?.name ?? "Client"} has been added.</p>
                  {sendingActivation ? (
                    <p className="text-sm text-muted-foreground">Sending activation invoice…</p>
                  ) : activationSent ? (
                    <p className="text-sm text-muted-foreground">
                      We&apos;ve sent the activation invoice to the client&apos;s contact email.
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      If they need to pay, send an activation invoice from the client&apos;s page.
                    </p>
                  )}
                  {created.accessCode?.code && (
                    <div className="rounded-lg border border-border/60 bg-background/50 p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Client registration code
                      </p>
                      <p className="mt-2 break-all rounded-md border border-border/60 bg-muted/40 px-3 py-2 font-mono text-base font-bold">
                        {created.accessCode.code}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Expires {new Date(created.accessCode.expiresAt).toLocaleString("en-GB")}. Copy it now, because we won&apos;t show it again.
                      </p>
                    </div>
                  )}
                  <div className="rounded-lg border border-border/60 bg-background/50 p-3.5 space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Email the client contact an invitation with their registration code.
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="inviteEmail" className={portalLabelClass}>Client contact email</Label>
                      <Input
                        id="inviteEmail"
                        type="email"
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                        placeholder="contact@organisation.gov.uk"
                        className={cn(portalInputClass, "h-10")}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 rounded-lg text-xs font-semibold"
                      onClick={sendClientInvite}
                      disabled={sendingInvite || inviteSent || !inviteEmail.trim()}
                    >
                      {sendingInvite ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending…
                        </>
                      ) : inviteSent ? (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Invite sent
                        </>
                      ) : (
                        <>
                          <Mail className="mr-2 h-4 w-4" />
                          Send client invite
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {created.client?.id ? (
                      <Button type="button" asChild className="h-9 rounded-lg text-xs font-semibold">
                        <Link href={`/admin/clients/${encodeURIComponent(created.client.id)}`}>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Open client
                        </Link>
                      </Button>
                    ) : (
                      <Button type="button" onClick={() => router.push("/admin/clients")} className="h-9 rounded-lg text-xs font-semibold">
                        View clients
                      </Button>
                    )}
                    <Button type="button" variant="outline" onClick={() => setCreated(null)} className="h-9 rounded-lg text-xs font-semibold">
                      Create another
                    </Button>
                  </div>
                </div>
              </div>
            </AdminAlert>
          ) : null
        }
        action={
          <Button asChild variant="outline" className="rounded-lg">
            <Link href="/admin/clients">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to clients
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <AdminPanel className="space-y-4">
            <AdminSectionHeader
              title="Organisation"
              description="The client's name and address."
            />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="clientName" className={portalLabelClass}>Organisation name</Label>
                <Input
                  id="clientName"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  placeholder="Met Police"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="legalName" className={portalLabelClass}>Legal name</Label>
                <Input
                  id="legalName"
                  value={form.legalName}
                  onChange={(event) => updateField("legalName", event.target.value)}
                  placeholder="Metropolitan Police Service"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="officeAddress" className={portalLabelClass}>Office address</Label>
                <Input
                  id="officeAddress"
                  value={form.officeAddress}
                  onChange={(event) => updateField("officeAddress", event.target.value)}
                  placeholder="Head office address"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="city" className={portalLabelClass}>City</Label>
                <Input
                  id="city"
                  value={form.city}
                  onChange={(event) => updateField("city", event.target.value)}
                  placeholder="London"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state" className={portalLabelClass}>County / region</Label>
                <Input
                  id="state"
                  value={form.state}
                  onChange={(event) => updateField("state", event.target.value)}
                  placeholder="Greater London"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="zipCode" className={portalLabelClass}>Postcode</Label>
                <Input
                  id="zipCode"
                  value={form.zipCode}
                  onChange={(event) => updateField("zipCode", event.target.value)}
                  placeholder="SW1A 1AA"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="timeZone" className={portalLabelClass}>Time zone</Label>
                <Input
                  id="timeZone"
                  value={form.timeZone}
                  onChange={(event) => updateField("timeZone", event.target.value)}
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-4">
            <AdminSectionHeader
              title="Main contact"
              description="The person we contact about registration."
            />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contactName" className={portalLabelClass}>Contact name</Label>
                <Input
                  id="contactName"
                  value={form.primaryContactName}
                  onChange={(event) => updateField("primaryContactName", event.target.value)}
                  placeholder="John Smith"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactEmail" className={portalLabelClass}>Contact email</Label>
                <Input
                  id="contactEmail"
                  type="email"
                  value={form.primaryContactEmail}
                  onChange={(event) => updateField("primaryContactEmail", event.target.value)}
                  placeholder="john.smith@example.gov.uk"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPhone" className={portalLabelClass}>Contact phone</Label>
                <Input
                  id="contactPhone"
                  value={form.primaryContactPhone}
                  onChange={(event) => updateField("primaryContactPhone", event.target.value)}
                  placeholder="020 7230 1212"
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-5">
            <AdminSectionHeader
              title="First contract"
              description="Choose the number of seats now. The contract starts when the client pays the activation invoice."
            />
            <div className="space-y-5">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className={portalLabelClass}>Contract type</Label>
                  <Select
                    value={form.contractTier}
                    onValueChange={(value) => updateContractTier(value as ContractTier)}
                  >
                    <SelectTrigger className={cn(portalInputClass, "h-10")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CONTRACT_TIERS).map(([tier, meta]) => (
                        <SelectItem key={tier} value={tier}>
                          {meta.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {CONTRACT_TIERS[form.contractTier].description}. The minimum is {CONTRACT_TIERS[form.contractTier].minimumSeats} seat{CONTRACT_TIERS[form.contractTier].minimumSeats === 1 ? "" : "s"}.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes" className={portalLabelClass}>Contract notes</Label>
                <Textarea
                  id="notes"
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                  placeholder="Anything useful, such as a purchase order number"
                  className={cn(portalInputClass, "min-h-24")}
                />
              </div>
            </div>
          </AdminPanel>
        </div>

        <AdminPanel className="h-fit space-y-4">
          <AdminSectionHeader
            title="Review"
            description="Check this, then create the client."
          />
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3 font-medium text-foreground">
              <span className={portalIconWrapLgClass}>
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              The client organisation
            </div>
            <div className="flex items-center gap-3 font-medium text-foreground">
              <span className={portalIconWrapLgClass}>
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              Main contact details
            </div>
            <div className="flex items-center gap-3 font-medium text-foreground">
              <span className={portalIconWrapLgClass}>
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              {CONTRACT_TIERS[form.contractTier].label} contract with{" "}
              {Number.isInteger(seatCount) && seatCount > 0 ? seatCount : 0} hiring manager seats
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 transition-colors hover:bg-muted/30">
              <Checkbox
                checked={form.issueAccessCode}
                onCheckedChange={(checked) => updateField("issueAccessCode", checked === true)}
                className="mt-0.5 rounded-md"
              />
              <span>
                <span className="block text-xs font-semibold text-foreground">Create a registration code</span>
                <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">
                  The main contact uses it to register. We only show it once, after you create the
                  client.
                </span>
              </span>
            </label>
            <Button
              type="button"
              className="h-10 w-full rounded-xl font-semibold"
              onClick={submit}
              disabled={isSubmitting || Boolean(created)}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating…
                </>
              ) : (
                <>
                  <KeyRound className="mr-2 h-4 w-4" />
                  Create client
                </>
              )}
            </Button>
          </div>
        </AdminPanel>
      </div>
    </div>
  );
}

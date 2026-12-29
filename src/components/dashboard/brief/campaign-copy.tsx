"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy } from "lucide-react";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { cn } from "@/lib/utils";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignDetail,
} from "@/services/hiring-manager-portal-client.service";

export type CopiedCampaign = { id: string; name: string; /** What couldn't come with it. */ missing: string[] };

/** Starts a new campaign from an earlier one. Copy on a campaign's page opens it already chosen. */
export function CampaignCopy({ copied, onCopy, onClear }: {
  copied: CopiedCampaign | null;
  onCopy: (campaign: HiringManagerCampaignDetail) => void;
  onClear: () => void;
}) {
  const { campaigns, interviewsOn } = useHiringManagerPortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const campaign = await HiringManagerPortalClientService.getCampaignDetail(id, { force: true });
      if (!campaign) throw new Error("We couldn't find that campaign. Choose another.");
      onCopy(campaign);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't copy that campaign. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const asked = useSearchParams().get("copy");
  const started = useRef(false);
  useEffect(() => {
    if (!asked || started.current) return;
    started.current = true;
    void copy(asked);
    // Only what the address asked for when the page opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  if (copied) {
    return (
      <div className="mb-7">
        <PortalAlert tone="info">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2" role="status">
            <div className="min-w-0 flex-1 basis-72">
              <p className="font-semibold">Copied from {copied.name}</p>
              <p>Just add a name and dates{interviewsOn ? ". The interview setup copies over when you save" : ""}.</p>
              {copied.missing.length ? <ul className="mt-1.5 list-disc space-y-1 pl-5">{copied.missing.map((text) => <li key={text}>{text}</li>)}</ul> : null}
            </div>
            <Button type="button" variant="outline" className="h-10" onClick={onClear}>Start empty instead</Button>
          </div>
        </PortalAlert>
      </div>
    );
  }
  if (!campaigns.length && !error && !busy) return null;
  return (
    <div className="mb-7 border-b border-border pb-7">
      <Label htmlFor="copy-from" className="mb-2 flex items-center gap-2 text-[1rem] font-semibold"><Copy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Copy an earlier campaign (optional)</Label>
      <Select value="" onValueChange={(id) => void copy(id)} disabled={busy}>
        <SelectTrigger id="copy-from" className={cn(portalInputClass, "h-11 text-[1rem]")}><SelectValue placeholder={busy ? "Copying…" : "Choose a campaign, or start empty"} /></SelectTrigger>
        <SelectContent>{campaigns.map(({ id, name, role }) => <SelectItem key={id} value={id}>{name}, {role}</SelectItem>)}</SelectContent>
      </Select>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">We don&apos;t copy names, dates or candidates.</p>
      {error ? <p role="alert" className="mt-2 text-destructive">{error}</p> : null}
    </div>
  );
}

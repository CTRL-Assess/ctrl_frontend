"use client";

import Link from "next/link";
import { useState } from "react";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useClientPortal } from "@/context/client-portal-provider";
import { type ClientArea, OWNER_CHOICES } from "@/lib/client/areas";

/** Owners choose whether candidates are part of their portal. The emails follow the same setting. */
export function CandidateSwitch() {
  const { access, can, portalUsers, setPortalUserAreas } = useClientPortal();
  const [asking, setAsking] = useState<"hide" | "both" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = portalUsers.find(({ id }) => id === access?.membershipId);
  if (!access?.isOwner || !me) return null;

  const shown = can("final_candidates");
  const others = portalUsers.filter(({ areas, id }) => id !== me.id && areas.includes("final_candidates"));
  const covered = others.some(({ invited }) => !invited);
  const rest = me.areas.filter((area) => !OWNER_CHOICES.includes(area));

  const save = async (areas: ClientArea[], allowBothRoles?: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const question = await setPortalUserAreas(me, areas, allowBothRoles);
      setAsking(question ? "both" : null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't save that.");
    } finally {
      setBusy(false);
    }
  };
  const show = (allowBothRoles?: boolean) => save([...rest, ...OWNER_CHOICES], allowBothRoles);
  const ask = (what: typeof asking) => { setError(null); setAsking(what); };

  return (
    <BriefCard boxed aria-labelledby="overview-candidates">
      <BriefCardTitle id="overview-candidates">Candidates</BriefCardTitle>
      <div className="mt-2 flex items-center justify-between gap-4">
        <Label htmlFor="show-candidates" className="cursor-pointer text-[1rem] font-normal">Show candidates</Label>
        <Switch id="show-candidates" aria-describedby="show-candidates-about" checked={shown} disabled={busy} onCheckedChange={(on) => (on ? void show() : ask("hide"))} />
      </div>
      <p id="show-candidates-about" className="mt-1.5 text-[0.9375rem] text-muted-foreground">
        {shown ? "You see final candidates and their scores, and get an email when someone is passed on." : "Candidates are hidden, and you don't get emails about them."}
      </p>
      {asking ? null : <Problem text={error} />}

      {asking === "hide" ? (
        <AskDialog
          title="Hide candidates?"
          about="You won't see candidates or get emails about them. You can turn this back on at any time."
          busy={busy}
          onClose={() => ask(null)}
          actions={(
            <>
              <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => ask(null)}>Cancel</Button>
              <Button type="button" variant={covered ? "default" : "outline"} className="h-10" disabled={busy} onClick={() => void save(rest)}>{busy ? "Saving…" : covered ? "Hide candidates" : "Hide anyway"}</Button>
              {covered ? null : <Button asChild className="h-10"><Link href="/client-dashboard/team?invite=recruitment">Invite recruitment</Link></Button>}
            </>
          )}
        >
          {covered ? null : (
            <p className="rounded-lg bg-warning/10 px-4 py-3 text-[0.9375rem]">
              {others.length
                ? "The person you invited to look after candidates hasn't joined yet. Until they do, nobody will be told when someone is passed on."
                : "Nobody else can see candidates. Invite someone from recruitment first, or nobody will be told when someone is passed on."}
            </p>
          )}
          <Problem text={error} />
        </AskDialog>
      ) : asking === "both" ? (
        <AskDialog
          title="You're also a hiring manager here"
          about="People who see final candidates usually aren't hiring managers too, because they would decide on candidates they put forward. You can allow it, and it will show on the record."
          busy={busy}
          onClose={() => ask(null)}
          actions={(
            <>
              <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => ask(null)}>Cancel</Button>
              <Button type="button" className="h-10" disabled={busy} onClick={() => void show(true)}>{busy ? "Saving…" : "Allow both"}</Button>
            </>
          )}
        >
          <Problem text={error} />
        </AskDialog>
      ) : null}
    </BriefCard>
  );
}

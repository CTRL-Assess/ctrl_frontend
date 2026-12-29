"use client";

import { useState } from "react";
import { BriefCallout } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass } from "@/components/dashboard/brief/page-header";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Choices } from "@/components/dashboard/client/portal/checked-field";
import { Button } from "@/components/ui/button";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { ANOTHER_GO_REASONS, questionsNextTime, reasonText, stoppedAssessment, type AnotherGo, type AnotherGoReason } from "@/lib/hiring-manager/another-go";
import { resultId, resultName } from "@/lib/hiring-manager/report-facts";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport } from "@/services/hiring-manager-portal-client.service";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
const givenBy = ({ by, at, reason }: AnotherGo) => `${by} gave them another go on ${day.format(new Date(at))}. ${reasonText(reason)}`.trim();

function GiveAnotherGo({ sessionId, attemptId, slug, name, onClose, onGiven }: { sessionId: string; attemptId: string; slug: string; name: string; onClose: () => void; onGiven: () => void }) {
  const [reason, setReason] = useState<AnotherGoReason | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useHoldPortalRefresh(true);

  const give = async () => {
    setTried(true);
    if (!reason || busy) return;
    setBusy(true);
    setError(null);
    try {
      await HiringManagerPortalClientService.giveAnotherGo({ candidateSessionId: sessionId, attemptId, reason });
      onClose();
      onGiven();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't give them another go. Try again.");
      setBusy(false);
    }
  };

  return (
    <AskDialog
      title={`Give another go at ${name}?`}
      about={`We'll email them, and they can start again from the beginning when they're ready. ${questionsNextTime(slug)} Your reason is kept in Activity.`}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" className="h-10" disabled={busy} onClick={() => void give()}>{busy ? "Saving…" : "Give another go"}</Button>
        </>
      }
    >
      <Choices label="What went wrong?" choices={ANOTHER_GO_REASONS} value={reason} onChange={setReason} disabled={busy} problem={tried && !reason ? "Choose what went wrong." : null} />
      {error ? <p role="alert" className="text-[0.9375rem] text-destructive">{error}</p> : null}
    </AskDialog>
  );
}

/** Assessments that stopped before the end, and a way to let the candidate take them again. */
export function StoppedAssessments({ report, onChange }: { report: HiringManagerCandidateReport; onChange: () => void }) {
  const [asking, setAsking] = useState<{ attemptId: string; slug: string; name: string } | null>(null);
  const decided = report.hmDecision === "approved" || report.hmDecision === "rejected";
  const stopped = report.results.flatMap((result) => {
    const found = stoppedAssessment(result);
    return found ? [{ ...found, id: resultId(result), slug: result.assessment, name: resultName(result) }] : [];
  });
  if (!stopped.length) return null;

  return (
    <section aria-label="Assessments that stopped" className="space-y-3">
      {stopped.map(({ id, slug, name, attemptId, state, why, goes }) => {
        const latest = goes.at(-1);
        if (state === "stopped") {
          return (
            <BriefCallout
              key={id}
              title={`${name} stopped`}
              action={decided ? null : <button type="button" className={headerMainClass} onClick={() => setAsking({ attemptId, slug, name })}>Give another go</button>}
            >
              <p>{why} {decided ? "You've already decided about them. To give them another go, change your decision first." : "They can't carry on unless you give them another go."}</p>
              {goes.map((go) => <p key={go.attemptId}>{givenBy(go)}</p>)}
            </BriefCallout>
          );
        }
        return (
          <p key={id} className="text-[0.9375rem] text-muted-foreground">
            <span className="font-semibold text-foreground">{name}.</span> {(state === "given" && latest ? [latest] : goes).map(givenBy).join(" ")}{state === "given" ? " They haven't started it again yet." : ""}
          </p>
        );
      })}
      {asking ? <GiveAnotherGo sessionId={report.sessionId} {...asking} onClose={() => setAsking(null)} onGiven={onChange} /> : null}
    </section>
  );
}

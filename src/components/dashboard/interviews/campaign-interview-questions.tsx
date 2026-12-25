"use client";

import { useCallback, useEffect, useState } from "react";
import { portalInputClass, portalPanelBorderClass } from "@/components/dashboard/portal/portal-design-tokens";
import { PortalAlert, PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { useQuestionChoice } from "@/lib/interviews/question-choice";
import { formatInterviewDay } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { CampaignQuestions, ChosenQuestions, QuestionSet } from "@/types/interview.types";
import { useScrollHere } from "./campaign-interview-link";
import { QuestionPicker } from "./question-picker";

const pathFor = (campaignId: string) => `/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/interview-questions`;

/** A campaign's questions, and what there is to choose from. */
export function useCampaignQuestions(campaignId: string) {
  const [data, setData] = useState<CampaignQuestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const path = pathFor(campaignId);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await interviewRequest<CampaignQuestions>(path));
    } catch (problem) {
      setError(messageFrom(problem));
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, setData, error, setError, load, path };
}

/** The questions under what each is looking for. */
export function QuestionList({ set: { areas, questions } }: { set: QuestionSet }) {
  return (
    <ul className="space-y-4">
      {areas.map((area) => (
        <li key={area.id}>
          <p className="font-semibold">{area.title}{area.level ? <span className="font-normal text-muted-foreground"> · Level {area.level}</span> : null}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {questions.filter(({ areaId }) => areaId === area.id).map(({ id, text }) => <li key={id} className="break-words">{text}</li>)}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** What everyone on the campaign is asked at interview. */
export function CampaignInterviewQuestions({ campaignId }: { campaignId: string }) {
  const { data, setData, error, setError, load, path } = useCampaignQuestions(campaignId);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const panel = useScrollHere("interview-questions", data !== null);
  const set = data?.set ?? null;

  const save = async (chosen: ChosenQuestions) => {
    setBusy(true);
    setError(null);
    try {
      setData(await interviewRequest<CampaignQuestions>(path, { method: "PUT", body: { chosen, replaces: set?.id ?? null } }));
      setEditing(false);
      setSaved(true);
    } catch (problem) {
      setError(messageFrom(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={panel} id="interview-questions" aria-label="Interview questions" className="scroll-mt-24">
      <PortalPanel padding={false} className="overflow-hidden">
        <div className={cn("border-b p-4", portalPanelBorderClass)}>
          <PortalSectionHeader title="Interview questions" description="Everyone on this campaign is asked the same questions. Choose them before you send anyone to interview. They can't change once the first interview starts." />
        </div>
        <div className="space-y-5 p-4 text-sm">
          {!data ? (
            error ? null : <p className="text-muted-foreground">Loading…</p>
          ) : editing ? (
            <Editor data={data} busy={busy} onSave={(chosen) => void save(chosen)} onCancel={() => { setEditing(false); void load(); }} />
          ) : (
            <>
              {set ? <QuestionList set={set} /> : null}
              {set ? (
                <p role="status" className="text-muted-foreground">
                  {saved ? "Saved. " : ""}
                  {data.locked ? "An interview has started, so these can't change." : `Chosen by ${set.savedBy} on ${formatInterviewDay(set.savedAt)}.`}
                </p>
              ) : !data.bank ? (
                <p className="text-muted-foreground">CTRL hasn&apos;t added its competencies and values yet, so you can&apos;t choose any questions.</p>
              ) : (
                <p>None chosen yet. Choose from CTRL&apos;s questions, write your own, or do both.</p>
              )}
              {data.locked || !data.bank ? null : (
                <Button type="button" variant={set ? "outline" : "default"} className="h-11" onClick={() => { setSaved(false); setEditing(true); }}>
                  {set ? "Change the questions" : "Choose the questions"}
                </Button>
              )}
            </>
          )}
          {error ? <p role="alert" className="text-destructive">{error}</p> : null}
          {error && !data ? <Button type="button" variant="outline" className="h-11" onClick={() => void load()}>Try again</Button> : null}
        </div>
      </PortalPanel>
    </section>
  );
}

function Editor({ data, busy, onSave, onCancel }: { data: CampaignQuestions; busy: boolean; onSave: (chosen: ChosenQuestions) => void; onCancel: () => void }) {
  const choice = useQuestionChoice(data, data.set);
  return (
    <>
      {data.copyFrom.length > 0 ? <CopyFrom campaigns={data.copyFrom} onCopy={choice.copy} /> : null}
      <QuestionPicker choice={choice} minutes={data.minutes} saved={data.own} />
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button type="button" className="h-11" disabled={busy || choice.problem !== null} onClick={() => onSave(choice.chosen)}>{busy ? "Saving…" : "Save the questions"}</Button>
        <Button type="button" variant="ghost" className="h-11" disabled={busy} onClick={onCancel}>Cancel</Button>
        {choice.problem ? <p className="text-muted-foreground">{choice.problem}</p> : null}
      </div>
    </>
  );
}

/** Starts from the questions on another of their campaigns. */
function CopyFrom({ campaigns, onCopy }: { campaigns: CampaignQuestions["copyFrom"]; onCopy: (set: QuestionSet) => number }) {
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const copy = async () => {
    setBusy(true);
    setSaid(null);
    try {
      const { set } = await interviewRequest<CampaignQuestions>(pathFor(from));
      if (!set) return setSaid({ text: "That campaign has no questions now.", tone: "error" });
      const left = onCopy(set);
      setSaid({
        text: left === 0 ? "Copied. Check them below, then save." : `Copied, except ${left} that CTRL has changed or taken out since. Check them below, then save.`,
        tone: "info",
      });
    } catch (problem) {
      setSaid({ text: messageFrom(problem), tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/30 p-4">
      <p className="font-semibold">Copy from another campaign</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={from} onValueChange={setFrom} disabled={busy}>
          <SelectTrigger aria-label="Campaign to copy from" className={cn(portalInputClass, "h-11 text-foreground sm:max-w-sm")}><SelectValue placeholder="Choose a campaign" /></SelectTrigger>
          <SelectContent>{campaigns.map(({ id, title }) => <SelectItem key={id} value={id}>{title}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="button" variant="outline" className="h-11 shrink-0" disabled={!from || busy} onClick={() => void copy()}>{busy ? "Copying…" : "Copy them"}</Button>
      </div>
      {said ? said.tone === "error" ? <PortalAlert tone="error">{said.text}</PortalAlert> : <p role="status">{said.text}</p> : null}
    </div>
  );
}

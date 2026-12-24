"use client";

import { useId, useState } from "react";
import {
  AdminAlert,
  AdminInlineLoading,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
} from "@/components/admin/admin-portal-ui";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { invalidateAdminResource, useAdminResource } from "@/lib/admin-resource-cache";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { draftFrom, newArea, problemWith, questionSetFrom, type AreaDraft } from "@/lib/interviews/question-draft";
import type { PublishedQuestions } from "@/types/interview.types";

const CACHE_KEY = "admin:interview-questions";
const NOTHING: PublishedQuestions[] = [];

const versionLine = ({ number, publishedAt, publishedBy }: PublishedQuestions) =>
  `Version ${number}, published ${formatDate(publishedAt)}${publishedBy ? ` by ${publishedBy}` : ""}`;

/** The questions every interview uses, and what each answer is scored on. */
export function InterviewQuestionsAdmin() {
  const { data: versions, error, loading, refetch } = useAdminResource<PublishedQuestions[]>(
    CACHE_KEY,
    "/api/admin/interview-questions",
    NOTHING,
  );
  const [published, setPublished] = useState<string | null>(null);
  const [current, ...earlier] = versions;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Interview questions"
        description="Every client's interviews use the same questions. Interviews that have already started keep the ones they began with."
        notice={error ? <AdminAlert>{error}</AdminAlert> : published ? <AdminAlert tone="info">{published}</AdminAlert> : null}
      />
      {loading && !current ? (
        <AdminInlineLoading message="Loading the questions…" />
      ) : error ? null : (
        <>
          <QuestionEditor
            // Starts again from whatever is current once something is published.
            key={current?.number ?? 0}
            current={current}
            onPublished={async (number) => {
              setPublished(`Version ${number} is published.`);
              window.scrollTo({ top: 0 });
              invalidateAdminResource(CACHE_KEY);
              await refetch();
            }}
          />
          {earlier.length > 0 ? (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">
                Earlier versions ({earlier.length})
              </summary>
              <ul className="space-y-3 pt-2">
                {earlier.map((version) => (
                  <li key={version.number}>
                    <AdminPanel className="space-y-3 text-sm">
                      <p className="font-semibold">{versionLine(version)}</p>
                      <ul className="list-disc space-y-1 pl-5">
                        {version.questions.map(({ id, areaId, text }) => (
                          <li key={id}>
                            {text} <span className="text-muted-foreground">({version.areas.find((area) => area.id === areaId)?.title})</span>
                          </li>
                        ))}
                      </ul>
                    </AdminPanel>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}

function QuestionEditor({ current, onPublished }: { current: PublishedQuestions | undefined; onPublished: (number: number) => Promise<void> }) {
  const [areas, setAreas] = useState(() => draftFrom(current));
  const [maxScore, setMaxScore] = useState(current?.maxScore ?? 5);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scoreId = useId();
  const questions = questionSetFrom(areas, maxScore);
  const changed = !current || JSON.stringify(questions) !== JSON.stringify(questionSetFrom(draftFrom(current), current.maxScore));

  const change = (key: number, to: Partial<AreaDraft>) =>
    setAreas((all) => all.map((area) => (area.key === key ? { ...area, ...to } : area)));
  const moveUp = (index: number) =>
    setAreas((all) => [...all.slice(0, index - 1), all[index], all[index - 1], ...all.slice(index + 1)]);

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const { number } = await interviewRequest<{ number: number }>("/admin/interview-questions", {
        method: "POST",
        body: { questions, replaces: current?.number ?? 0 },
      });
      await onPublished(number);
    } catch (problem) {
      setError(messageFrom(problem));
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4" aria-labelledby="questions-now">
      <AdminSectionHeader
        title={current ? "The questions now" : "The first questions"}
        titleId="questions-now"
        description={current ? `${versionLine(current)}.` : "Nobody can fill in an interview until some are published."}
      />
      <AdminPanel className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Label htmlFor={scoreId}>Highest score</Label>
          <p className="mt-1 text-sm text-muted-foreground">Each competency and value is scored from 1 up to this.</p>
        </div>
        <Select value={String(maxScore)} onValueChange={(value) => setMaxScore(Number(value))}>
          <SelectTrigger id={scoreId} className="h-11 sm:w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => <SelectItem key={score} value={String(score)}>{score}</SelectItem>)}
          </SelectContent>
        </Select>
      </AdminPanel>
      <ol className="space-y-4">
        {areas.map((area, index) => (
          <li key={area.key}>
            <AreaEditor
              area={area}
              number={index + 1}
              onChange={(to) => change(area.key, to)}
              onMoveUp={index > 0 ? () => moveUp(index) : undefined}
              onRemove={areas.length > 1 ? () => setAreas((all) => all.filter(({ key }) => key !== area.key)) : undefined}
            />
          </li>
        ))}
      </ol>
      {error ? <AdminAlert>{error}</AdminAlert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" className="h-11" onClick={() => setAreas((all) => [...all, newArea(Math.max(...all.map(({ key }) => key)) + 1)])}>
          Add a competency or value
        </Button>
        <Button
          type="button"
          className="h-11"
          disabled={!changed || busy}
          onClick={() => {
            const problem = problemWith(questions);
            setError(problem);
            if (!problem) setConfirming(true);
          }}
        >
          Publish…
        </Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish these questions?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              {questions.questions.length} question{questions.questions.length === 1 ? "" : "s"}, for every client&apos;s interviews that haven&apos;t started. They can be replaced later, but not taken back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
            <Button type="button" disabled={busy} onClick={() => void publish()}>{busy ? "Publishing…" : "Publish"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

const LINES = [
  { field: "questions", label: "Questions" },
  { field: "positive", label: "Signs of a strong answer" },
  { field: "negative", label: "Signs of a weak answer (optional)" },
] as const;

function AreaEditor({
  area,
  number,
  onChange,
  onMoveUp,
  onRemove,
}: {
  area: AreaDraft;
  number: number;
  onChange: (to: Partial<AreaDraft>) => void;
  onMoveUp?: () => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const name = area.title.trim() || `number ${number}`;
  return (
    <AdminPanel className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-title`}>{number}. Competency or value</Label>
          <Input id={`${id}-title`} className="h-11" maxLength={200} value={area.title} onChange={(event) => onChange({ title: event.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-kind`}>Kind</Label>
          <Select value={area.kind} onValueChange={(kind) => onChange({ kind: kind as AreaDraft["kind"] })}>
            <SelectTrigger id={`${id}-kind`} className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="competency">Competency</SelectItem>
              <SelectItem value="value">Value</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Put each question and each sign on its own line.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {LINES.map(({ field, label }) => (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={`${id}-${field}`}>{label}</Label>
            <Textarea id={`${id}-${field}`} className="min-h-36 leading-6" value={area[field]} onChange={(event) => onChange({ [field]: event.target.value })} />
          </div>
        ))}
      </div>
      {onMoveUp || onRemove ? (
        <div className="flex flex-wrap gap-2">
          {onMoveUp ? <Button type="button" variant="ghost" className="h-11 sm:h-9" aria-label={`Move ${name} up`} onClick={onMoveUp}>Move up</Button> : null}
          {onRemove ? <Button type="button" variant="ghost" className="h-11 sm:h-9" aria-label={`Remove ${name}`} onClick={onRemove}>Remove</Button> : null}
        </div>
      ) : null}
    </AdminPanel>
  );
}

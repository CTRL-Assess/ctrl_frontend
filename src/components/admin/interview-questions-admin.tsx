"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Download, Plus, Upload } from "lucide-react";
import {
  AdminAlert,
  AdminInlineLoading,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
} from "@/components/admin/admin-portal-ui";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { draftOf, EMPTY_QUESTION, QuestionFields, questionProblem, writtenFrom } from "@/components/dashboard/interviews/question-fields";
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
import { invalidateAdminResource, useAdminResource } from "@/lib/admin-resource-cache";
import { downloadCsv } from "@/lib/export-csv";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { bankProblem, changesTo, hasChanges, inWords, LIMITS, newReference } from "@/lib/interviews/question-bank";
import { COLUMN_NAMES, mergeRows, readRows, toRows } from "@/lib/interviews/question-sheet";
import type { BankArea, BankQuestion, Level, PublishedBank, QuestionBank } from "@/types/interview.types";

const CACHE_KEY = "admin:interview-questions";
const NOTHING: PublishedBank = { current: null, earlier: [] };
const EMPTY_BANK: QuestionBank = { areas: [], questions: [] };
const LEVELS = [1, 2, 3] as const;
const ALL = "all";
/** The rest are a click away, so a big bank doesn't slow the page. */
const SHOWN = 50;

const versionLine = ({ number, publishedAt, publishedBy }: Omit<PublishedBank["earlier"][number], "questions">) =>
  `Version ${number}, published ${formatDate(publishedAt)}${publishedBy ? ` by ${publishedBy}` : ""}`;

/** What hiring managers choose their interview questions from. */
export function InterviewQuestionsAdmin() {
  const { data, error, loading, refetch } = useAdminResource<PublishedBank>(CACHE_KEY, "/api/admin/interview-questions", NOTHING);
  const [published, setPublished] = useState<string | null>(null);
  const { current, earlier } = data;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Interview questions"
        description="Hiring managers choose from these for each campaign, and can add their own. A campaign keeps the wording it chose, whatever changes here."
        notice={error ? <AdminAlert>{error}</AdminAlert> : published ? <AdminAlert tone="info">{published}</AdminAlert> : null}
      />
      {loading && !current ? (
        <AdminInlineLoading message="Loading the questions…" />
      ) : error ? null : (
        <>
          <BankEditor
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
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">Earlier versions ({earlier.length})</summary>
              <ul className="list-disc space-y-1 pl-5 pt-1 text-sm">
                {earlier.map((version) => (
                  <li key={version.number}>
                    {versionLine(version)}, with {version.questions} question{version.questions === 1 ? "" : "s"}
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

function BankEditor({ current, onPublished }: { current: PublishedBank["current"]; onPublished: (number: number) => Promise<void> }) {
  const before: QuestionBank = current ?? EMPTY_BANK;
  const [bank, setBank] = useState<QuestionBank>({ areas: before.areas, questions: before.questions });
  /** The question being written: its reference, or "new". */
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = changesTo(before, bank);
  const changed = hasChanges(changes);

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const { number } = await interviewRequest<{ number: number }>("/admin/interview-questions", {
        method: "POST",
        body: { bank, replaces: current?.number ?? 0 },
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
    <section className="space-y-6" aria-labelledby="bank-now">
      <AdminSectionHeader
        title={current ? "The bank now" : "The first version"}
        titleId="bank-now"
        description={current ? `${versionLine(current)}.` : "Add the competencies and values first. Hiring managers can write their own questions for them until yours are ready."}
      />
      <Spreadsheet bank={bank} onChange={setBank} />
      <Areas bank={bank} onChange={setBank} />
      <Questions bank={bank} onChange={setBank} editing={editing} setEditing={setEditing} />
      {error ? <AdminAlert>{error}</AdminAlert> : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button
          type="button"
          className="h-11"
          disabled={!changed || busy}
          onClick={() => {
            const writing = bank.areas.length > 0 && editing !== null;
            const problem = writing ? "Press Done or Cancel on the question you're writing first." : bankProblem(bank);
            setError(problem);
            if (!problem) setConfirming(true);
          }}
        >
          Publish…
        </Button>
        <p role="status" className="text-sm text-muted-foreground">{changed ? `Not published yet: ${inWords(changes)}.` : "No changes to publish."}</p>
      </div>
      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish these changes?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              {inWords(changes)}. Hiring managers at every client see this when they choose questions. Campaigns that already have theirs keep them.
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

type Part = { bank: QuestionBank; onChange: (bank: QuestionBank) => void };

function Spreadsheet({ bank, onChange }: Part) {
  const [problems, setProblems] = useState<string[]>([]);
  const [undo, setUndo] = useState<{ bank: QuestionBank; said: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const upload = async (chosen: File) => {
    setBusy(true);
    setUndo(null);
    try {
      const merged = mergeRows(bank, await readRows(chosen));
      setProblems(merged.problems);
      if (merged.problems.length > 0) return;
      onChange(merged.bank);
      setUndo({ bank, said: `From ${chosen.name}: ${inWords(changesTo(bank, merged.bank))}. Nothing is removed.` });
    } catch {
      setProblems(["That file couldn't be read. Use an Excel file (.xlsx) or a CSV file."]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPanel className="space-y-4 text-sm">
      <div>
        <h3 className="text-base font-semibold">Use a spreadsheet</h3>
        <p className="mt-1 text-muted-foreground">
          Download it, add or change rows, then upload it. Each row is one question, with each sign on its own line in the cell. Leave the reference empty for a new question. Uploading never removes anything.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {/* The mark at the start tells Excel which alphabet it's in. */}
        <Button type="button" variant="outline" className="h-11" onClick={() => downloadCsv("interview-questions.csv", [`\uFEFF${COLUMN_NAMES[0]}`, ...COLUMN_NAMES.slice(1)], toRows(bank))}>
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />Download
        </Button>
        <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => file.current?.click()}>
          <Upload className="mr-2 h-4 w-4" aria-hidden="true" />{busy ? "Reading…" : "Upload"}
        </Button>
        <input
          ref={file}
          type="file"
          accept=".xlsx,.csv"
          aria-label="Spreadsheet to upload"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const [chosen] = event.target.files ?? [];
            // So the same file can be chosen again once it's fixed.
            event.target.value = "";
            if (chosen) void upload(chosen);
          }}
        />
      </div>
      {problems.length > 0 ? (
        <div role="alert" className="text-destructive">
          <p className="font-medium">Nothing was added. Fix {problems.length === 1 ? "this" : `these ${problems.length}`} and upload it again.</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {problems.slice(0, 10).map((problem) => <li key={problem}>{problem}</li>)}
            {problems.length > 10 ? <li>And {problems.length - 10} more.</li> : null}
          </ul>
        </div>
      ) : null}
      {undo ? (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-info/40 bg-info/10 px-4 py-2">
          <p>{undo.said} Check it below, then publish.</p>
          <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={() => { onChange(undo.bank); setUndo(null); }}>Undo</Button>
        </div>
      ) : null}
    </AdminPanel>
  );
}

function Areas({ bank, onChange }: Part) {
  const { areas, questions } = bank;
  const set = (areaId: string, to: Partial<BankArea>) => onChange({ ...bank, areas: areas.map((area) => (area.id === areaId ? { ...area, ...to } : area)) });
  return (
    <AdminPanel className="space-y-4 text-sm">
      <h3 className="text-base font-semibold">Competencies and values</h3>
      {areas.length > 0 ? (
        <ol className="space-y-3">
          {areas.map((area, index) => {
            const mine = questions.filter(({ areaId }) => areaId === area.id).length;
            const name = area.title.trim() || `number ${index + 1}`;
            return (
              <li key={area.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center">
                <Input aria-label={`Name of competency or value ${index + 1}`} className="h-11" maxLength={LIMITS.title} value={area.title} onChange={(event) => set(area.id, { title: event.target.value })} />
                <Select value={area.kind} disabled={mine > 0} onValueChange={(kind) => set(area.id, { kind: kind as BankArea["kind"] })}>
                  <SelectTrigger aria-label={`Kind of ${name}`} className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="competency">Competency</SelectItem>
                    <SelectItem value="value">Value</SelectItem>
                  </SelectContent>
                </Select>
                <span className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11"
                    disabled={index === 0}
                    aria-label={`Move ${name} up`}
                    onClick={() => onChange({ ...bank, areas: [...areas.slice(0, index - 1), area, areas[index - 1], ...areas.slice(index + 1)] })}
                  >
                    Move up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11"
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      if (mine > 0 && !window.confirm(`Remove "${name}" and its ${mine} question${mine === 1 ? "" : "s"} from the bank?`)) return;
                      onChange({ areas: areas.filter((one) => one !== area), questions: questions.filter(({ areaId }) => areaId !== area.id) });
                    }}
                  >
                    Remove
                  </Button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <Button type="button" variant="outline" className="h-11" onClick={() => onChange({ ...bank, areas: [...areas, { id: newReference("area"), kind: "competency", title: "" }] })}>
        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add a competency or value
      </Button>
    </AdminPanel>
  );
}

const areaLabel = (areas: readonly BankArea[], { areaId, level }: Pick<BankQuestion, "areaId" | "level">) =>
  `${areas.find(({ id }) => id === areaId)?.title || "No name"}${level ? `, level ${level}` : ""}`;

function Questions({ bank, onChange, editing, setEditing }: Part & { editing: string | null; setEditing: (question: string | null) => void }) {
  const { areas, questions } = bank;
  const [areaId, setAreaId] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [shown, setShown] = useState(SHOWN);
  const id = useId();
  const gone = editing !== null && editing !== "new" && !questions.some((one) => one.id === editing);
  useEffect(() => {
    if (gone) setEditing(null);
  }, [gone, setEditing]);
  if (areas.length === 0) return null;
  const chosen = areas.some((area) => area.id === areaId) ? areaId : ALL;
  const found = areas
    .flatMap((area) => questions.filter((question) => question.areaId === area.id))
    .filter((question) => (chosen === ALL || question.areaId === chosen) && (level === ALL || String(question.level) === level));
  const save = (question: BankQuestion) => {
    const exists = questions.some((one) => one.id === question.id);
    onChange({ ...bank, questions: exists ? questions.map((one) => (one.id === question.id ? question : one)) : [...questions, question] });
    setEditing(null);
  };

  return (
    <AdminPanel className="space-y-4 text-sm">
      <h3 className="text-base font-semibold">Questions</h3>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-area`}>Show</Label>
          {/* Changing these could hide the question that's being written. */}
          <Select value={chosen} disabled={editing !== null} onValueChange={setAreaId}>
            <SelectTrigger id={`${id}-area`} className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Every competency and value</SelectItem>
              {areas.map((area) => <SelectItem key={area.id} value={area.id}>{area.title || "No name"}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-level`}>Level</Label>
          <Select value={level} disabled={editing !== null} onValueChange={setLevel}>
            <SelectTrigger id={`${id}-level`} className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Every level</SelectItem>
              {LEVELS.map((one) => <SelectItem key={one} value={String(one)}>Level {one}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="outline" className="h-11" disabled={editing === "new"} onClick={() => setEditing("new")}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add a question
        </Button>
      </div>
      {editing === "new" ? (
        <QuestionEditor
          areas={areas}
          question={{ id: newReference("Q"), areaId: chosen === ALL ? areas[0].id : chosen, level: level === ALL ? null : (Number(level) as Level), text: "", positive: [], negative: [] }}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}
      {found.length === 0 ? (
        <p className="text-muted-foreground">{questions.length === 0 ? "None yet." : "None here."}</p>
      ) : (
        <ul aria-label="Questions" className="divide-y divide-border rounded-md border border-border">
          {found.slice(0, shown).map((question) =>
            editing === question.id ? (
              <li key={question.id} className="p-3">
                <QuestionEditor areas={areas} question={question} onSave={save} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li key={question.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="break-words font-medium">{question.text}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {areaLabel(areas, question)} · {question.positive.length + question.negative.length || "No"} sign{question.positive.length + question.negative.length === 1 ? "" : "s"} · {question.id}
                  </p>
                </div>
                <span className="flex shrink-0 gap-1">
                  <Button type="button" variant="ghost" className="h-11 sm:h-9" aria-label={`Edit "${question.text}"`} onClick={() => setEditing(question.id)}>Edit</Button>
                  <Button type="button" variant="ghost" className="h-11 sm:h-9" aria-label={`Remove "${question.text}"`} onClick={() => onChange({ ...bank, questions: questions.filter((one) => one !== question) })}>Remove</Button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {found.length > shown ? (
        <Button type="button" variant="outline" className="h-11" onClick={() => setShown(shown + SHOWN)}>Show more ({found.length - shown} left)</Button>
      ) : null}
    </AdminPanel>
  );
}

function QuestionEditor({ areas, question, onSave, onCancel }: { areas: BankArea[]; question: BankQuestion; onSave: (question: BankQuestion) => void; onCancel: () => void }) {
  const [areaId, setAreaId] = useState(question.areaId);
  const [level, setLevel] = useState<Level | null>(question.level);
  const [draft, setDraft] = useState(question.text ? draftOf(question) : EMPTY_QUESTION);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const area = areas.find((one) => one.id === areaId);
  const competency = area?.kind === "competency";
  return (
    <div role="group" aria-label={question.text ? "Edit question" : "New question"} className="space-y-4 rounded-md border border-primary/40 bg-primary/5 p-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-area`}>Competency or value</Label>
          <Select value={areaId} onValueChange={setAreaId}>
            <SelectTrigger id={`${id}-area`} className="h-11 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>{areas.map((area) => <SelectItem key={area.id} value={area.id}>{area.title || "No name"}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {competency ? (
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-level`}>Level</Label>
            <Select value={level ? String(level) : ""} onValueChange={(value) => setLevel(Number(value) as Level)}>
              <SelectTrigger id={`${id}-level`} className="h-11 bg-card"><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>{LEVELS.map((one) => <SelectItem key={one} value={String(one)}>Level {one}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
      <QuestionFields draft={draft} onChange={setDraft} />
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="h-11"
          onClick={() => {
            const problem = !area ? "Choose a competency or value." : competency && !level ? "Choose a level." : questionProblem(draft);
            setError(problem);
            if (!problem) onSave({ id: question.id, areaId, level: competency ? level : null, ...writtenFrom(draft) });
          }}
        >
          Done
        </Button>
        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

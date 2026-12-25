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
import { Textarea } from "@/components/ui/textarea";
import { invalidateAdminResource, useAdminResource } from "@/lib/admin-resource-cache";
import { interviewRequest, InterviewRequestError, messageFrom } from "@/lib/interviews/client";
import { inMonths, LONGEST_REASON, MOST_MONTHS, oldRecordsProblem, whatWillGo, type OldRecords } from "@/lib/old-records";

const PATH = "/admin/old-records";
const CACHE_KEY = "admin:old-records";
const NOTHING: OldRecords = { setting: null, due: null };

/** CTRL chooses how long candidates' records are kept, and turns deletion on or off. */
export function OldRecordsAdmin() {
  const { data, error, loading, mutate, refetch } = useAdminResource<OldRecords>(CACHE_KEY, `/api${PATH}`, NOTHING);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const { setting, due } = data;
  const announce = (tone: "info" | "error", text: string) => {
    setNotice({ tone, text });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Deleting old records"
        description="Choose how long to keep candidates' records. It's the same for every client."
        notice={error ? <AdminAlert>{error}</AdminAlert> : notice ? <AdminAlert tone={notice.tone}>{notice.text}</AdminAlert> : null}
      />
      {loading && data === NOTHING ? (
        <AdminInlineLoading message="Loading…" />
      ) : error ? null : (
        <>
          <AdminPanel className="space-y-2">
            <AdminSectionHeader
              title={setting?.on ? `Records are deleted after ${inMonths(setting.months)}` : "Old records aren't being deleted"}
              description={
                setting
                  ? `${setting.on ? "Set" : "Turned off"} by ${setting.setBy} on ${formatDate(setting.setAt)}.`
                  : "Nobody has turned this on yet."
              }
            />
            {setting?.on ? (
              <>
                <p className="whitespace-pre-line break-words text-sm">Why: {setting.reason}</p>
                <p className="text-sm">{whatWillGo(due ?? 0, setting.months)}</p>
              </>
            ) : null}
          </AdminPanel>

          <SettingForm
            // Starts again from whatever is saved now.
            key={setting?.id ?? "none"}
            setting={setting}
            onSaved={(next) => {
              mutate(next);
              announce("info", next.setting?.on ? `Records are now deleted after ${inMonths(next.setting.months)}.` : "Deletion is off. Nothing more will be deleted.");
            }}
            onOutOfDate={(message) => {
              announce("error", message);
              invalidateAdminResource(CACHE_KEY);
              void refetch();
            }}
          />

          <AdminPanel className="space-y-3 text-sm">
            <AdminSectionHeader title="What happens" />
            <ul className="list-disc space-y-2 pl-5">
              <li>The months count from the final decision: rejected, hired or not proceeding. If there wasn&apos;t one, they count from when the campaign ended.</li>
              <li>The candidate&apos;s name, contact details, answers, scores, interviews and notes are deleted. So is their account, if they have nothing else on CTRL.</li>
              <li>Each campaign&apos;s totals stay the same, but nobody can be identified from them.</li>
              <li>Records on hold are kept, and so are those of anyone with an open request about their data.</li>
            </ul>
          </AdminPanel>
        </>
      )}
    </div>
  );
}

function SettingForm({
  setting,
  onSaved,
  onOutOfDate,
}: {
  setting: OldRecords["setting"];
  onSaved: (next: OldRecords) => void;
  /** Someone else changed it first, so this form starts again from theirs. */
  onOutOfDate: (message: string) => void;
}) {
  const id = useId();
  const [months, setMonths] = useState(setting ? String(setting.months) : "");
  const [reason, setReason] = useState(setting?.reason ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<"checking" | "saving" | "stopping" | null>(null);
  /** How many records would go, while they decide. */
  const [checking, setChecking] = useState<number | null>(null);

  const run = async (doing: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(doing);
    setProblem(null);
    try {
      await work();
    } catch (failure) {
      setChecking(null);
      if (failure instanceof InterviewRequestError && failure.status === 409) onOutOfDate(failure.message);
      else setProblem(messageFrom(failure));
    } finally {
      setBusy(null);
    }
  };
  const save = (keep: { months: number; reason: string } | null) =>
    run(keep ? "saving" : "stopping", async () => {
      const next = await interviewRequest<OldRecords>(PATH, { method: "PUT", body: { keep, replaces: setting?.id ?? null } });
      setChecking(null);
      onSaved(next);
    });

  return (
    <AdminPanel>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const wrong = oldRecordsProblem(months, reason);
          if (wrong) return setProblem(wrong);
          void run("checking", async () => {
            const { due } = await interviewRequest<OldRecords>(`${PATH}?months=${Number(months)}`);
            setChecking(due ?? 0);
          });
        }}
        noValidate
      >
        <div className="space-y-2">
          <Label htmlFor={`${id}-months`}>Months to keep records</Label>
          <Input
            id={`${id}-months`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MOST_MONTHS}
            value={months}
            onChange={(event) => setMonths(event.target.value)}
            className="max-w-32"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-reason`}>Why this long?</Label>
          <Textarea
            id={`${id}-reason`}
            value={reason}
            maxLength={LONGEST_REASON}
            onChange={(event) => setReason(event.target.value)}
            aria-describedby={`${id}-reason-help`}
          />
          <p id={`${id}-reason-help`} className="text-xs text-muted-foreground">Kept with the date and your name, in case a client or the ICO asks.</p>
        </div>
        {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" className="min-h-11" disabled={busy !== null}>
            {busy === "checking" ? "Checking…" : setting?.on ? "Save changes" : "Turn on"}
          </Button>
          {setting?.on ? (
            <Button type="button" variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => void save(null)}>
              {busy === "stopping" ? "Turning off…" : "Turn off"}
            </Button>
          ) : null}
        </div>
      </form>

      <AlertDialog open={checking !== null} onOpenChange={(open) => (open || busy ? undefined : setChecking(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete records after {inMonths(Number(months))}?</AlertDialogTitle>
            <AlertDialogDescription>{whatWillGo(checking ?? 0, Number(months))}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={busy !== null}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              className="min-h-11"
              disabled={busy !== null}
              onClick={() => void save({ months: Number(months), reason: reason.trim() })}
            >
              {busy === "saving" ? "Saving…" : setting?.on ? "Save changes" : "Turn on"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminPanel>
  );
}

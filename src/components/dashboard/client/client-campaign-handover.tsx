"use client";

import { useId, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { portalAlertErrorClass } from "@/components/dashboard/portal/portal-design-tokens";
import type { ClientHiringManagerSeat } from "@/types/client-portal";
import { cn } from "@/lib/utils";

const LATER = "later";
const theirCampaigns = (count: number) =>
  count === 1 ? "their campaign" : `their ${count} campaigns`;
const seatName = ({ seatLabel, seatNumber }: ClientHiringManagerSeat) =>
  seatLabel ?? (seatNumber ? `Seat ${seatNumber}` : "their seat");
const problemText = (problem: unknown, fallback: string) =>
  problem instanceof Error ? problem.message : fallback;

/** Asks who takes over the person's campaigns before taking away their seat. */
export function ReleaseSeatDialog({
  manager,
  others,
  onRelease,
  onClose,
}: {
  manager: ClientHiringManagerSeat;
  others: ClientHiringManagerSeat[];
  onRelease: (newOwner?: ClientHiringManagerSeat) => Promise<void>;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = useId();
  const seat = seatName(manager);
  const campaigns = manager.openCampaigns;
  const mustChoose = campaigns > 0 && others.length > 0;

  const release = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRelease(others.find(({ documentId }) => documentId === choice));
      onClose();
    } catch (problem) {
      setError(problemText(problem, "The seat could not be released."));
      setBusy(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {manager.name} from {seat}?</AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            They won&apos;t be able to open your campaigns or candidates any more.
            {campaigns > 0 && others.length === 0
              ? ` Nobody can open ${theirCampaigns(campaigns)} until you invite someone to ${seat}, who will take over.`
              : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mustChoose ? (
          <div className="space-y-2">
            <p id={label} className="text-sm font-medium text-foreground">
              Who takes over {theirCampaigns(campaigns)}?
            </p>
            <Select value={choice} onValueChange={setChoice} disabled={busy}>
              <SelectTrigger aria-labelledby={label} className="h-11">
                <SelectValue placeholder="Choose someone" />
              </SelectTrigger>
              <SelectContent>
                {others.map(({ documentId, name, email }) => (
                  <SelectItem key={documentId} value={documentId}>
                    {name} ({email})
                  </SelectItem>
                ))}
                <SelectItem value={LATER}>Decide later</SelectItem>
              </SelectContent>
            </Select>
            {choice === LATER ? (
              <p className="text-sm text-muted-foreground">
                Until you do, nobody can open {theirCampaigns(campaigns)}. Choose someone under
                Previous hiring managers, or invite someone new to {seat}.
              </p>
            ) : null}
          </div>
        ) : null}
        {error ? (
          <p role="alert" className={cn(portalAlertErrorClass, "text-sm")}>
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={busy || (mustChoose && !choice)}
            onClick={() => void release()}
          >
            {busy ? "Removing…" : "Remove from seat"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** For someone who has left and whose campaigns nobody runs yet. */
export function MoveCampaigns({
  from,
  others,
  onMove,
}: {
  from: ClientHiringManagerSeat;
  others: ClientHiringManagerSeat[];
  onMove: (to: ClientHiringManagerSeat) => Promise<void>;
}) {
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = useId();
  const newOwner = others.find(({ documentId }) => documentId === choice);

  const move = async () => {
    if (!newOwner) return;
    setBusy(true);
    setError(null);
    try {
      await onMove(newOwner);
    } catch (problem) {
      setError(problemText(problem, "The campaigns could not be moved."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-warning/40 bg-warning/10 p-4">
      <p id={label} className="text-sm text-foreground">
        <strong className="font-semibold">
          Nobody can open {from.openCampaigns === 1 ? "this campaign" : "these campaigns"}.
        </strong>{" "}
        {others.length > 0
          ? "Choose who takes over."
          : `Invite someone to ${seatName(from)} and they will take over.`}
      </p>
      {others.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={choice} onValueChange={setChoice} disabled={busy}>
            <SelectTrigger aria-labelledby={label} className="h-11 bg-background">
              <SelectValue placeholder="Choose someone" />
            </SelectTrigger>
            <SelectContent>
              {others.map(({ documentId, name, email }) => (
                <SelectItem key={documentId} value={documentId}>
                  {name} ({email})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            className="h-11 shrink-0"
            disabled={!newOwner || busy}
            onClick={() => void move()}
          >
            {busy ? "Moving…" : "Move campaigns"}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

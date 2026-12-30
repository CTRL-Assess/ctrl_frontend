"use client";

import { useId, useState } from "react";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ClientHiringManagerSeat } from "@/types/client-portal";

const LATER = "later";
const theirCampaigns = (count: number) => (count === 1 ? "their campaign" : `their ${count} campaigns`);
export const seatName = ({ seatLabel, seatNumber }: ClientHiringManagerSeat) =>
  seatLabel ?? (seatNumber ? `Seat ${seatNumber}` : "their seat");
const problemText = (problem: unknown, fallback: string) => (problem instanceof Error ? problem.message : fallback);

/** Everyone who could take over, all in sight. */
export function WhoTakesOver({ label, people, first, later = false, value, onChange, disabled }: {
  label: string;
  people: readonly ClientHiringManagerSeat[];
  /** Someone who isn't on the team yet. */
  first?: { key: string; name: string };
  /** Lets them leave it for now. */
  later?: boolean;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const choices = [...(first ? [{ ...first, email: "" }] : []), ...people.map(({ documentId, name, email }) => ({ key: documentId, name, email })), ...(later ? [{ key: LATER, name: "Decide later", email: "" }] : [])];
  return (
    <div>
      <p id={id} className="font-semibold">{label}</p>
      <RadioGroup aria-labelledby={id} className="mt-1 max-h-64 gap-0 overflow-y-auto" value={value} onValueChange={onChange} disabled={disabled}>
        {choices.map(({ key, name, email }) => (
          <div key={key} className="flex items-center gap-3 pl-0.5">
            <RadioGroupItem id={`${id}-${key}`} value={key} />
            <Label htmlFor={`${id}-${key}`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center py-1.5 font-normal leading-snug">
              <span className="break-words">{name}</span>
              {email ? <span className="break-all text-[0.875rem] text-muted-foreground">{email}</span> : null}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}

/** Asks who takes over the person's campaigns before taking away their seat. */
export function ReleaseSeatDialog({ manager, others, onRelease, onClose, onDone }: {
  manager: ClientHiringManagerSeat;
  others: ClientHiringManagerSeat[];
  onRelease: (newOwner?: ClientHiringManagerSeat) => Promise<void>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seat = seatName(manager);
  const campaigns = manager.openCampaigns;
  const mustChoose = campaigns > 0 && others.length > 0;

  const release = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRelease(others.find(({ documentId }) => documentId === choice));
      onDone();
    } catch (problem) {
      setError(problemText(problem, "We couldn't release the seat."));
      setBusy(false);
    }
  };

  return (
    <AskDialog
      title={`Remove ${manager.name} from ${seat}?`}
      about={`They won't be able to open your campaigns or candidates any more.${campaigns > 0 && others.length === 0 ? ` Nobody can open ${theirCampaigns(campaigns)} until you invite someone to ${seat}, who will take over.` : ""}`}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" variant="destructive" className="h-10" disabled={busy || (mustChoose && !choice)} onClick={() => void release()}>
            {busy ? "Removing…" : "Remove from seat"}
          </Button>
        </>
      }
    >
      {mustChoose ? <WhoTakesOver label={`Who takes over ${theirCampaigns(campaigns)}?`} people={others} later value={choice} onChange={setChoice} disabled={busy} /> : null}
      {choice === LATER ? (
        <p className="text-[0.9375rem] text-muted-foreground">
          Until you do, nobody can open {theirCampaigns(campaigns)}. Open {manager.name} under People who&apos;ve left to choose someone, or invite someone new to {seat}.
        </p>
      ) : null}
      <Problem text={error} />
    </AskDialog>
  );
}

/** For someone who has left and whose campaigns nobody runs yet. */
export function MoveCampaigns({ from, others, onMove, onInvite }: {
  from: ClientHiringManagerSeat;
  others: ClientHiringManagerSeat[];
  onMove: (to: ClientHiringManagerSeat) => Promise<void>;
  /** Left out when their old seat isn't free. */
  onInvite?: () => void;
}) {
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newOwner = others.find(({ documentId }) => documentId === choice);

  const move = async () => {
    if (!newOwner) return;
    setBusy(true);
    setError(null);
    try {
      await onMove(newOwner);
    } catch (problem) {
      setError(problemText(problem, "We couldn't move the campaigns."));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p>
        <strong className="font-semibold">Nobody can open {from.openCampaigns === 1 ? "this campaign" : `these ${from.openCampaigns} campaigns`}.</strong>{" "}
        {others.length > 0 ? "Choose who takes over." : `Invite someone to ${seatName(from)} and they will take over.`}
      </p>
      {others.length > 0 ? <WhoTakesOver label="Who takes over?" people={others} value={choice} onChange={setChoice} disabled={busy} /> : null}
      <Problem text={error} />
      <div className="flex flex-wrap gap-2.5">
        {others.length > 0 ? <Button type="button" className="h-10" disabled={!newOwner || busy} onClick={() => void move()}>{busy ? "Moving…" : "Move campaigns"}</Button> : null}
        {onInvite ? <Button type="button" variant={others.length > 0 ? "outline" : "default"} className="h-10" disabled={busy} onClick={onInvite}>Invite someone new</Button> : null}
      </div>
    </div>
  );
}

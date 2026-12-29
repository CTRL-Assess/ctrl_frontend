"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCandidatePortal } from "@/context/candidate-portal-provider";
import { getApplicationKey } from "@/lib/candidate/portal";
import { sanitiseAccessCode } from "@/lib/security/input-sanitization";
import { CandidateSessionService } from "@/services/candidate-session.service";

const DIDNT_WORK = "That access code didn't work. Check it, or ask your hiring team for a new one.";

/** Adds a session with the access code from their email, then opens it. */
export function AccessCodeForm({ initialCode = "", onAdded, autoFocus }: { initialCode?: string; onAdded?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const { refresh } = useCandidatePortal();
  const [code, setCode] = useState(initialCode);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // The pop-up and the page can both have one.
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const accessCode = sanitiseAccessCode(code);
    if (!accessCode) return setError("Enter your access code.");
    setSending(true);
    setError("");
    try {
      const added = await CandidateSessionService.joinWithAccessCode(accessCode);
      await refresh({ force: true });
      const key = added ? getApplicationKey(added) : "";
      onAdded?.();
      router.replace(key ? `/candidate-dashboard?session=${encodeURIComponent(key)}` : "/candidate-dashboard", { scroll: false });
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : DIDNT_WORK);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-3">
      <div className="ctrl-field">
        <label htmlFor={id}>Access code</label>
        <Input
          id={id}
          name="accessCode"
          placeholder=" "
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-said`}
          className="font-mono uppercase tracking-widest"
          value={code}
          onChange={(event) => setCode(sanitiseAccessCode(event.target.value))}
        />
      </div>
      {error ? (
        <p id={`${id}-said`} role="alert" className="text-[0.9375rem] font-medium text-destructive">{error}</p>
      ) : (
        <p id={`${id}-said`} className="text-[0.9375rem] text-muted-foreground">It&apos;s in the email from your hiring team.</p>
      )}
      <Button type="submit" disabled={sending || !code.trim()} className="h-11 justify-self-start px-5 font-semibold">
        {sending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
        Add session
      </Button>
    </form>
  );
}

/** A pop-up with the access code form, opened from the side bar. */
export function AddSessionDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add a session</DialogTitle>
          <DialogDescription>Enter the access code from your hiring team.</DialogDescription>
        </DialogHeader>
        <AccessCodeForm autoFocus onAdded={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

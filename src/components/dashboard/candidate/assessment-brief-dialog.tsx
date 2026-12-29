"use client";

import { Clock } from "lucide-react";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <section aria-label={title}>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[0.9375rem] leading-relaxed text-muted-foreground">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}

/**
 * The "What to expect" button and its pop-up. It only explains: Start is beside
 * it, and opens the readiness checks. Keep it in line with those checks and
 * their rules, in `assessment/lockdown/assessment-lockdown.tsx`.
 */
export function AssessmentBriefDialog({ title, about, duration, needsAudio }: {
  title: string;
  about?: string;
  duration?: string;
  needsAudio: boolean;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={headerQuietClass} aria-label={`What to expect: ${title}`}>
          What to expect
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="text-[1.25rem] font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-[0.9375rem] leading-relaxed">
            {about ?? "What you need, and what happens when you start."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {duration ? (
            <p className="flex items-center gap-2 font-semibold">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Takes about {duration}
            </p>
          ) : null}
          <List
            title="What you need"
            items={[
              "A desktop or laptop with a keyboard. You can't use a phone or tablet.",
              "One monitor. Disconnect any others.",
              ...(needsAudio ? ["Headphones or speakers. We'll check you can hear them."] : []),
              "A quiet place and a steady internet connection.",
            ]}
          />
          <List
            title="What happens"
            items={[
              "We check your computer is ready first.",
              "The assessment then fills your screen until you submit it.",
              "We don't monitor the instructions or practice.",
              "Once the assessed section opens, we record it if you switch tabs or windows, leave fullscreen, copy or paste.",
            ]}
          />
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <button type="button" className={headerMainClass}>Close</button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

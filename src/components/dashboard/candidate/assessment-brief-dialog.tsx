"use client";

import { Clock, Info } from "lucide-react";
import { portalDialogShellClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <section aria-label={title}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary">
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
        <Button type="button" variant="outline" className="h-10 gap-2 font-semibold" aria-label={`What to expect: ${title}`}>
          <Info className="h-4 w-4" aria-hidden="true" />
          What to expect
        </Button>
      </DialogTrigger>
      <DialogContent className={cn(portalDialogShellClass, "max-h-[90dvh] overflow-y-auto sm:max-w-[480px]")}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-display text-lg font-bold tracking-tight">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {about ?? "What you need, and what happens when you start."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {duration ? (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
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
            <Button type="button" className="h-10 font-semibold">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

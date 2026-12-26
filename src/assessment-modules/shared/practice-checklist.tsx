import { Check } from "lucide-react";

/** Live checklist above a practice workspace: ticks off as the candidate tries each thing. */
export function PracticeChecklist({ items }: { items: ReadonlyArray<{ label: string; done: boolean }> }) {
  const doneCount = items.filter((item) => item.done).length;
  const allDone = doneCount === items.length;
  return (
    <section
      aria-labelledby="practice-checklist-title"
      className={`rounded-lg border px-4 py-3 transition-colors motion-reduce:transition-none ${allDone ? "border-[hsl(var(--typing-correct)/0.5)] bg-[hsl(var(--typing-correct)/0.06)]" : "border-primary/25 bg-primary/5"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="practice-checklist-title" className="text-sm font-semibold">
          {allDone ? "You've done everything here, so you're ready for the assessed section" : "Try these in practice"}
        </h2>
        <span className="text-xs font-medium tabular-nums text-muted-foreground" aria-live="polite">
          {doneCount} of {items.length} done
        </span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
        {items.map((item) => (
          <li key={item.label} className={`flex items-center gap-2 text-sm ${item.done ? "text-foreground" : "text-muted-foreground"}`}>
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${item.done ? "border-[hsl(var(--typing-correct))] bg-[hsl(var(--typing-correct))] text-white" : "border-border bg-card"}`}
              aria-hidden="true"
            >
              {item.done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
            </span>
            <span className={item.done ? "line-through decoration-muted-foreground/50" : ""}>{item.label}</span>
            <span className="sr-only">{item.done ? "(done)" : "(not done yet)"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

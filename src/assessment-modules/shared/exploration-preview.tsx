"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ExplorationInactiveCard } from "./exploration-inactive-card";

type PreviewSection = { title: string; items: readonly string[] };

/** Navigation-only walkthrough. It cannot write to practice or attempt state. */
export function ExplorationPreview({ title, description, sections }: {
  title: string;
  description: string;
  sections: readonly PreviewSection[];
}) {
  const [selected, setSelected] = useState(0);
  const active = sections[Math.min(selected, sections.length - 1)];

  return <div className="space-y-5 border border-border bg-card p-5 sm:p-7">
    <div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      <p className="mt-2 text-xs text-muted-foreground">Walkthrough only · no timer, score or saved responses</p>
    </div>
    {active ? <div className="grid gap-5 lg:grid-cols-[minmax(180px,240px)_minmax(0,1fr)]">
      <nav aria-label="Workspace sections" className="flex flex-wrap gap-2 lg:flex-col">
        {sections.map((section, index) => <Button
          key={`${index}-${section.title}`}
          type="button"
          variant="outline"
          className={`h-auto min-h-11 max-w-full justify-start whitespace-normal text-left ${selected === index ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary" : "bg-background"}`}
          aria-current={selected === index ? "step" : undefined}
          onClick={() => setSelected(index)}
        ><span className="mr-2 tabular-nums">{index + 1}.</span>{section.title}</Button>)}
      </nav>
      <div className="min-w-0 space-y-3">
      <section aria-live="polite" className="border-l-4 border-primary bg-primary/5 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Section {selected + 1} of {sections.length}</p>
        <h4 className="mt-2 text-lg font-semibold">{active.title}</h4>
        <ul className="mt-4 space-y-2 text-sm leading-6">
          {active.items.map((item, index) => <li key={`${index}-${item}`} className="border border-border bg-card px-3 py-2">{item}</li>)}
        </ul>
        {sections.length > 1 ? <div className="mt-5 flex flex-wrap justify-between gap-3">
          <Button type="button" variant="outline" disabled={selected === 0} onClick={() => setSelected((value) => value - 1)}>Previous section</Button>
          <Button type="button" disabled={selected === sections.length - 1} onClick={() => setSelected((value) => value + 1)}>Next section</Button>
        </div> : null}
      </section>
      {sections.filter((_, index) => index !== selected).slice(0, 2).map((section) => <ExplorationInactiveCard key={section.title} title={section.title} />)}
      </div>
    </div> : <p className="text-sm text-muted-foreground">The workspace walkthrough is unavailable.</p>}
  </div>;
}

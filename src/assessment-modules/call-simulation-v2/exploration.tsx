"use client";

import { useState } from "react";
import type { CallField, CallScenario } from "./incident-workspace";
import { ExplorationInactiveCard } from "../shared/exploration-inactive-card";

const groups = [
  { id: "caller", title: "Caller information", guidance: "Use this part for details about the person making the call." },
  { id: "system", title: "System information", guidance: "Use this part for references and information supplied by the system." },
  { id: "intelligence", title: "Intelligence", guidance: "Use this part for relevant information learned during the call." },
  { id: "incident", title: "Incident details", guidance: "Use this part for the event and its location." },
] as const;

function ExplorationField({ field, value, onChange }: { field: CallField; value: string; onChange: (value: string) => void }) {
  const control = field.control === "textarea" ? (
    <textarea rows={4} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-28 w-full rounded-md border border-input bg-background p-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" />
  ) : field.control === "select" ? (
    <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
      <option value="">Select an option</option>
      {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  ) : (
    <input type="text" inputMode={field.inputMode} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" />
  );
  return <label className={field.control === "textarea" ? "block text-sm font-medium sm:col-span-2" : "block text-sm font-medium"}>{field.label}{control}</label>;
}

export function CallSimulationExploration({ scenario }: { scenario: CallScenario }) {
  const sections = groups
    .map((group) => ({ ...group, fields: scenario.fields.filter((field) => field.section === group.id) }))
    .filter((group) => group.fields.length > 0);
  const [selected, setSelected] = useState(0);
  const [entries, setEntries] = useState<Record<string, string>>({});
  const active = sections[Math.min(selected, sections.length - 1)];

  if (!active) return <p className="border border-border bg-card p-6 text-sm">The call record preview is unavailable.</p>;

  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-7">
      <h3 className="text-xl font-semibold">Get to know the call record</h3>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Choose a section, read its guidance and try the fields. These entries stay in this walkthrough; they are not saved, scored or carried into practice.</p>
      <div className="mt-6 grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)_260px]">
        <nav aria-label="Call record sections" className="flex flex-wrap gap-2 lg:flex-col">
          {sections.map((section, index) => (
            <button key={section.id} type="button" aria-current={index === selected ? "step" : undefined} onClick={() => setSelected(index)} className={`min-h-12 rounded-md border px-3 py-2 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${index === selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary"}`}>
              <span className="mr-2 tabular-nums">{index + 1}.</span>{section.title}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-3">
          <section aria-labelledby="call-explore-active-title" aria-live="polite" className="rounded-lg border-2 border-primary bg-card p-5 sm:p-6">
            <p className="text-xs font-semibold text-primary">Section {selected + 1} of {sections.length}</p>
            <h4 id="call-explore-active-title" className="mt-2 text-lg font-semibold">{active.title}</h4>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {active.fields.map((field) => <ExplorationField key={field.id} field={field} value={entries[field.id] ?? ""} onChange={(value) => setEntries((current) => ({ ...current, [field.id]: value }))} />)}
            </div>
          </section>
          <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2">
            {sections.filter((section) => section.id !== active.id).slice(0, 2).map((section) => <ExplorationInactiveCard key={section.id} title={section.title} />)}
          </div>
        </div>

        <aside className="self-start rounded-lg border border-primary/25 bg-primary/5 p-5" aria-label="Walkthrough guidance">
          <p className="text-xs font-semibold text-primary">Section {selected + 1} of {sections.length}</p>
          <h4 className="mt-2 text-lg font-semibold">{active.title}</h4>
          <p className="mt-4 text-sm leading-7">{active.guidance}</p>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">The assessed call uses the fields supplied for your session.</p>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
            <button type="button" disabled={selected === 0} onClick={() => setSelected((current) => current - 1)} className="min-h-11 rounded-md border border-border bg-card px-3 text-sm font-medium disabled:opacity-50">Previous</button>
            <button type="button" disabled={selected === sections.length - 1} onClick={() => setSelected((current) => current + 1)} className="min-h-11 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50">Next section</button>
          </div>
        </aside>
      </div>
    </div>
  );
}

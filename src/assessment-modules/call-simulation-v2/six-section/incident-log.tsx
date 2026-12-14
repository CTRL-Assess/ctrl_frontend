"use client";

import { useId, type ReactNode } from "react";
import { SECTION_ACCENTS, type SixSectionField, type SixSectionGroup } from "./model";

const inputClass =
  "mt-2 w-full rounded-md border border-input bg-background px-3 text-base font-normal text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60";

export function LogField({
  field,
  value,
  disabled,
  onChange,
  idPrefix,
}: {
  field: SixSectionField;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  idPrefix: string;
}) {
  const id = `${idPrefix}-${field.id}`;
  const control =
    field.type === "textarea" ? (
      <textarea
        id={id}
        rows={5}
        value={value}
        disabled={disabled}
        spellCheck
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} min-h-32 resize-y py-2 leading-7`}
      />
    ) : field.type === "select" ? (
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} min-h-11`}
      >
        <option value="">Select an option</option>
        {field.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    ) : (
      <input
        id={id}
        type={field.type === "tel" ? "tel" : "text"}
        inputMode={field.type === "tel" ? "tel" : undefined}
        autoComplete="off"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} min-h-11`}
      />
    );
  return (
    <div className={field.wide || field.type === "textarea" ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className="block text-sm font-semibold">
        {field.label}
      </label>
      {control}
    </div>
  );
}

/** Vertical section list: numbered, colour-keyed, with a "You are here" marker. */
export function SectionNav({
  groups,
  active,
  onSelect,
  label,
  counts,
}: {
  groups: SixSectionGroup[];
  active: number;
  onSelect: (index: number) => void;
  label: string;
  counts?: (group: SixSectionGroup) => string | null;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2 lg:flex-col">
      {groups.map((group, index) => {
        const current = index === active;
        const accent = SECTION_ACCENTS[index % SECTION_ACCENTS.length]!;
        const count = counts?.(group);
        return (
          <button
            key={group.title}
            type="button"
            aria-current={current ? "location" : undefined}
            onClick={() => onSelect(index)}
            className={`min-h-12 rounded-md border border-l-4 px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none lg:w-full ${accent.border} ${
              current
                ? "border-y-primary border-r-primary bg-primary text-primary-foreground ring-2 ring-primary/30"
                : `border-y-border border-r-border ${accent.soft} text-foreground hover:border-y-primary hover:border-r-primary`
            }`}
          >
            <span className="block">
              <span className="tabular-nums">{index + 1}.</span> {group.title}
            </span>
            {current ? (
              <span className="mt-0.5 block text-xs font-medium text-primary-foreground/85">You are here</span>
            ) : count ? (
              <span className="mt-0.5 block text-xs font-medium text-muted-foreground tabular-nums">{count}</span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

/**
 * The incident log: six sections on the left, the chosen section's boxes on
 * the right. The same six sections and 17 boxes appear in every call.
 */
export function IncidentLog({
  groups,
  values,
  active,
  onSelect,
  onChange,
  disabled,
  aside,
  idPrefix,
}: {
  groups: SixSectionGroup[];
  values: Record<string, string>;
  active: number;
  onSelect: (index: number) => void;
  onChange: (field: string, value: string) => void;
  disabled: boolean;
  aside?: ReactNode;
  idPrefix?: string;
}) {
  const fallbackId = useId();
  const prefix = idPrefix ?? fallbackId;
  const group = groups[active] ?? groups[0]!;
  const accent = SECTION_ACCENTS[active % SECTION_ACCENTS.length]!;
  const filled = (entry: SixSectionGroup) => {
    const done = entry.fields.filter((field) => values[field.id]?.trim()).length;
    return done ? `${done} of ${entry.fields.length} filled` : null;
  };
  return (
    <div className={`grid gap-5 ${aside ? "lg:grid-cols-[220px_minmax(0,1fr)_280px]" : "lg:grid-cols-[220px_minmax(0,1fr)]"}`}>
      <SectionNav groups={groups} active={active} onSelect={onSelect} label="Incident log sections" counts={filled} />
      <section
        aria-labelledby={`${prefix}-section-title`}
        className={`min-w-0 rounded-lg border border-l-4 border-border bg-card p-5 sm:p-6 ${accent.border}`}
      >
        <p className="text-xs font-semibold text-muted-foreground">
          Section {active + 1} of {groups.length}
        </p>
        <h3 id={`${prefix}-section-title`} className="mt-1 text-lg font-semibold">
          {group.title}
        </h3>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {group.fields.map((field) => (
            <LogField
              key={field.id}
              field={field}
              idPrefix={prefix}
              value={values[field.id] ?? ""}
              disabled={disabled}
              onChange={(value) => onChange(field.id, value)}
            />
          ))}
        </div>
      </section>
      {aside}
    </div>
  );
}

"use client";

import { useId } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PORTAL_NAMES, roleDetail, type MyRole } from "@/lib/auth/my-roles";
import { cn } from "@/lib/utils";

/** Being asked at sign-in, for people who'd rather not have a default. */
export const ASK = "ask";

/** One of someone's roles to pick, in the same words and order everywhere. */
export function RoleChoices({ label, roles, value, disabled, withAsk = false, onChange }: {
  label: string;
  roles: readonly MyRole[];
  value: string;
  disabled: boolean;
  withAsk?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const choices = [
    ...(withAsk ? [{ value: ASK, name: "Ask me each time", detail: null }] : []),
    ...roles.map((role) => ({ value: role.id, name: PORTAL_NAMES[role.portalRole], detail: roleDetail(role) })),
  ];
  return (
    <RadioGroup aria-label={label} value={value} disabled={disabled} onValueChange={onChange} className="gap-2.5">
      {choices.map((choice) => (
        <label
          key={choice.value}
          className={cn(
            "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors",
            value === choice.value ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted/50",
            disabled && "cursor-default",
          )}
        >
          <RadioGroupItem value={choice.value} aria-labelledby={`${id}-${choice.value}`} className="shrink-0" />
          <span id={`${id}-${choice.value}`} className="min-w-0">
            <span className="block font-medium text-foreground">{choice.name}</span>{" "}
            {choice.detail ? <span className="block break-words text-sm text-muted-foreground">{choice.detail}</span> : null}
          </span>
        </label>
      ))}
    </RadioGroup>
  );
}

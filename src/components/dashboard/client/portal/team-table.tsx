"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { BriefFlag, BriefPill, briefTable } from "@/components/dashboard/brief/brief-ui";
import { cn } from "@/lib/utils";

export type TeamPanelProps = {
  /** The id of the row that opened it. */
  returnTo: string;
  onClose: () => void;
  /** Closes it and says what happened. */
  onDone: (said: string) => void;
};

export function InvitedPill({ person }: { person: { expired: boolean } }) {
  return person.expired ? <span className="text-[0.875rem]"><BriefFlag tone="warn">Invitation expired</BriefFlag></span> : <BriefPill>Invited</BriefPill>;
}

export type TeamRow = {
  id: string;
  name: string;
  /** Beside the name, such as Owner. */
  mark?: ReactNode;
  /** Under the name. */
  email?: string;
  /** One for each heading after the first. */
  cells: ReactNode[];
};

/** One role on a line, with what it means for them. */
export type RoleLine = { role: string; about?: ReactNode };
export function RoleLines({ roles }: { roles: readonly RoleLine[] }) {
  return (
    <ul className="space-y-1">
      {roles.map(({ role, about }) => (
        <li key={role} className="break-words">
          <span className="font-medium">{role}</span>
          {about ? <span className="block text-[0.875rem] text-muted-foreground">{about}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** One row for each person. The whole row opens them. */
export function TeamTable({ label, headings, rows, looking, hrefFor, onLook }: {
  label: string;
  headings: readonly string[];
  rows: readonly TeamRow[];
  looking: string;
  hrefFor: (id: string) => string;
  onLook: (id: string) => void;
}) {
  const { cell, head } = briefTable;
  const look = (event: MouseEvent, id: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onLook(id);
  };
  return (
    <div className={briefTable.shell}>
      <table role="table" aria-label={label} className={cn(briefTable.table, "table-fixed")}>
        <thead role="rowgroup">
          <tr role="row">
            {headings.map((heading, index) => <th key={heading} scope="col" role="columnheader" className={cn(head, index === 0 && "w-1/2")}>{heading}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup" className="[&>tr:last-child>*]:border-0">
          {rows.map(({ id, name, mark, email, cells }) => (
            <tr key={id} role="row" aria-label={name} className={cn("ctrl-list-row relative transition-colors duration-150", looking === id ? "bg-primary/10" : "[@media(hover:hover)]:hover:bg-muted/60")}>
              <th scope="row" role="rowheader" className={cn(cell, "ctrl-list-name ctrl-list-name-alone font-normal")}>
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <Link
                    prefetch={false}
                    id={`team-${id}`}
                    href={hrefFor(id)}
                    onClick={(event) => look(event, id)}
                    aria-current={looking === id ? "true" : undefined}
                    className="min-w-0 break-words font-semibold after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                  >
                    {name}
                  </Link>
                  {mark}
                </span>
                {email ? <span className="block break-all text-[0.875rem] text-muted-foreground">{email}</span> : null}
              </th>
              {cells.map((content, index) => <td key={headings[index + 1]} role="cell" className={cn(cell, "break-words", index === cells.length - 1 ? "ctrl-list-when" : "ctrl-list-score")}>{content}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

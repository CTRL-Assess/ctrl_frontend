"use client";

import { useId, useState } from "react";
import { Bookmark, Check, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MOST_SAVED, useSavedFilters, withoutTyped } from "@/hooks/use-saved-filters";
import { cn } from "@/lib/utils";

const small = "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const field = "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-[0.9375rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Names the filters in use, and opens them again in one click. */
export function SavedFilters({ query, onOpen }: { /** What the list shows now. */ query: string; onOpen: (query: string) => void }) {
  const { saved, save, rename, remove } = useSavedFilters();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const id = useId();
  const now = withoutTyped(query);
  const already = saved.find((item) => item.query === now);
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); setRenaming(null); setName(""); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-10 gap-2 px-3.5"><Bookmark className={cn("h-4 w-4", already && "fill-current")} aria-hidden="true" />{already ? <span className="sr-only">Saved filter: </span> : null}<span className="max-w-[12rem] truncate">{already ? already.name : "Saved filters"}</span></Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[21rem] max-w-[calc(100vw-2rem)] p-0">
        {saved.length ? (
          <ul aria-label="Saved filters" className="max-h-72 overflow-y-auto p-2">
            {saved.map((item) => (
              <li key={item.id}>
                {renaming?.id === item.id ? (
                  <form className="flex items-center gap-1 py-0.5" onSubmit={(event) => { event.preventDefault(); if (renaming.name.trim()) { rename(item.id, renaming.name); setRenaming(null); } }}>
                    <input autoFocus aria-label={`New name for ${item.name}`} maxLength={60} value={renaming.name} onChange={(event) => setRenaming({ id: item.id, name: event.target.value })} className={field} />
                    <button type="submit" aria-label="Save the new name" className={small}><Check className="h-4 w-4" aria-hidden="true" /></button>
                  </form>
                ) : (
                  <div className="flex items-center">
                    <button type="button" aria-current={item === already ? "true" : undefined} onClick={() => { onOpen(item.query); setOpen(false); }} className={cn("min-h-10 min-w-0 flex-1 truncate rounded-md px-2.5 text-left text-[0.9375rem] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", item === already && "font-semibold")}>{item.name}</button>
                    <button type="button" aria-label={`Rename ${item.name}`} onClick={() => setRenaming({ id: item.id, name: item.name })} className={small}><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                    <button type="button" aria-label={`Delete ${item.name}`} onClick={() => remove(item.id)} className={small}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <div className={cn("p-4", saved.length && "border-t border-border")}>
          {already ? (
            <p className="text-[0.9375rem] text-muted-foreground">You&apos;re looking at {already.name}. Change the filters to save another.</p>
          ) : !now ? (
            <p className="text-[0.9375rem] text-muted-foreground">Pick some filters first, then save them here.</p>
          ) : saved.length >= MOST_SAVED ? (
            <p className="text-[0.9375rem] text-muted-foreground">You can save up to {MOST_SAVED}. Delete one to save another.</p>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) { save(name, query); setName(""); setOpen(false); } }}>
              <label htmlFor={id} className="mb-1.5 block text-[0.9375rem] font-semibold">Save the filters you&apos;re using</label>
              <div className="flex gap-2">
                <input id={id} value={name} maxLength={60} autoComplete="off" placeholder="Name, such as Night team" onChange={(event) => setName(event.target.value)} className={field} />
                <Button type="submit" className="h-10" disabled={!name.trim()}>Save</Button>
              </div>
            </form>
          )}
          <p className="mt-2.5 text-[0.875rem] text-muted-foreground">Saved in this browser only, without any name or email you searched for.</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

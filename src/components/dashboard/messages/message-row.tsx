import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
export const messageDay = (at: string) => (Number.isNaN(Date.parse(at)) ? "" : DAY.format(new Date(at)));

/** One conversation in a list. It opens in a side panel, which gives the focus back to it. */
export function MessageRow({ id, title, about, pill, onOpen }: { id: string; title: string; about: string; pill?: ReactNode; onOpen: () => void }) {
  return (
    <li>
      <button
        id={id}
        type="button"
        onClick={onOpen}
        className="flex w-full items-center justify-between gap-4 rounded-md py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0">
          <span className="block break-words font-semibold">{title}</span>
          <span className="block text-muted-foreground">{about}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">{pill}<ChevronRight className="h-5 w-5" aria-hidden="true" /></span>
      </button>
    </li>
  );
}

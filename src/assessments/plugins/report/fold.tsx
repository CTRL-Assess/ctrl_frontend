"use client";

import { createContext, useContext, type ReactNode } from "react";

/** True where there's room for everything, such as a pop-up, so nothing is folded away. */
export const ShowEverything = createContext(false);

/** Extra detail behind its title, unless the page shows everything. */
export function Fold({ title, className, titleClassName, children }: { title: string; className?: string; titleClassName?: string; children: ReactNode }) {
  if (useContext(ShowEverything)) {
    return <div className={className}><p className={titleClassName}>{title}</p>{children}</div>;
  }
  return <details className={className}>
    <summary className={`min-h-11 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${titleClassName ?? ""}`}>{title}</summary>
    {children}
  </details>;
}

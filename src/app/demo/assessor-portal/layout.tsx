import type { Metadata } from "next";
import { notFound } from "next/navigation";

/**
 * Stage 2 assessor portal PROTOTYPE. Local development only, with fictional
 * data. The production portal is expected at /assessor-dashboard behind an
 * `assessor` role in middleware, backed by the domain API.
 */
export const metadata: Metadata = { title: "Assessor portal (prototype)", robots: { index: false, follow: false } };

export default function AssessorPrototypeLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return children;
}

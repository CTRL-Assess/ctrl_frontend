import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isVercelPreviewDeployment } from "@/lib/security/content-security-policy";

/**
 * Stage 2 assessor portal PROTOTYPE, with fictional data. Shown in local
 * development and on Vercel previews, never in production. The production portal is expected at /assessor-dashboard behind an
 * `assessor` role in middleware, backed by the domain API.
 */
export const metadata: Metadata = { title: "Assessor portal (prototype)", robots: { index: false, follow: false } };

// Decided for each request, so a build can't be reused with the page left on.
export const dynamic = "force-dynamic";

export default function AssessorPrototypeLayout({ children }: { children: React.ReactNode }) {
  const enabled = process.env.NODE_ENV === "development" || isVercelPreviewDeployment();
  if (!enabled) notFound();
  return children;
}

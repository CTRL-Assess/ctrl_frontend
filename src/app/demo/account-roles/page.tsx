import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClientHiringManagersContent } from "@/components/dashboard/client/client-hiring-managers-content";
import { ClientShell } from "@/components/dashboard/client/client-shell";

/**
 * The real client team screen outside the signed-in area, with its account menu,
 * so e2e/smoke/roles.smoke.ts can switch roles and invite people. It has no data
 * of its own: the test supplies the API responses. Development only.
 */
export const metadata: Metadata = {
  title: "Several roles preview",
  robots: { index: false, follow: false },
};

export default function DemoAccountRolesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <ClientShell>
      <ClientHiringManagersContent />
    </ClientShell>
  );
}

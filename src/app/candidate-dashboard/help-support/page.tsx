import { redirect } from "next/navigation";

/** The old address. Emails already sent still link to it. */
export default async function OldSupportPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { action } = await searchParams;
  redirect(typeof action === "string" ? `/candidate-dashboard/support?action=${encodeURIComponent(action)}` : "/candidate-dashboard/support");
}

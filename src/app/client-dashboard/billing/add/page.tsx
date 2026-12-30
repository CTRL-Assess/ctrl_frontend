import type { Metadata } from "next";
import { ClientAddToPlan } from "@/components/dashboard/client/client-add-to-plan";

export const metadata: Metadata = { title: "Add to your plan" };

export default function ClientAddToPlanPage() {
  return <ClientAddToPlan />;
}

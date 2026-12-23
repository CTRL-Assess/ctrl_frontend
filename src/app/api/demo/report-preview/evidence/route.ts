// LOCAL PREVIEW ONLY: development builds serve this, production returns 404.
// The fixture text, IDs and answer order are made up. Never commit released
// questions, answers or marking criteria here: the repo's history keeps them.
import { NextResponse } from "next/server";
import evidence from "@/lib/demo/demo-candidate-evidence.json";

export function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new NextResponse(null, { status: 404 });
  const id = new URL(request.url).searchParams.get("campaignAssessmentId");
  const data = id ? (evidence as Record<string, unknown>)[id] : undefined;
  return data ? NextResponse.json({ data }) : NextResponse.json({ error: "Unknown" }, { status: 404 });
}

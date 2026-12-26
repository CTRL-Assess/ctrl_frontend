import { NextResponse } from "next/server";

/** Detailed scorer evidence is not part of the public report v0.3 demo. */
export function GET() {
  return NextResponse.json({ error: "This example doesn't include the detailed evidence" }, {
    status: 410,
    headers: { "Cache-Control": "no-store" },
  });
}

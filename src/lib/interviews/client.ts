/** Something the server refused, with wording that can be shown to people. */
export class InterviewRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type InterviewRequest = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** Finishes sending even if the page is closed. */
  keepalive?: boolean;
};

/** Asks one of the website's interview routes, such as "/assessor/interviews". */
export async function interviewRequest<T>(
  path: string,
  { method = "GET", body, keepalive }: InterviewRequest = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    cache: "no-store",
    keepalive,
    ...(body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const answer = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!response.ok) {
    throw new InterviewRequestError(
      answer.error ?? "Something went wrong. Please try again.",
      response.status,
    );
  }
  return answer.data as T;
}

export const messageFrom = (problem: unknown) =>
  problem instanceof InterviewRequestError
    ? problem.message
    : "Couldn't reach CTRL. Check your connection and try again.";

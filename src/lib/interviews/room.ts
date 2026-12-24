import type { InterviewForm, InterviewRoomRecord } from "@/types/interview.types";
import { interviewRequest, InterviewRequestError, messageFrom, type InterviewRequest } from "./client";
import { canType, isOpen } from "./form";

/** How often each screen asks whether anything has changed. */
const ASK_MS = 2_000;
const ASK_HIDDEN_MS = 15_000;
/** Typing is saved this long after it starts, so at most once a second. */
const SAVE_MS = 1_000;
const RETRY_MS = 3_000;
/** The website signs people out after half an hour without this. */
const STAY_SIGNED_IN_MS = 10 * 60_000;

type Versions = { version: number; formVersion: number };

export type RoomState = {
  record: InterviewRoomRecord | null;
  /** What this person has typed, or what's saved when someone else is typing. */
  form: InterviewForm | null;
  /** Why it can't be shown, or can't be shown any more. */
  closed: string | null;
  connection: "ok" | "lost" | "signed_out";
  /** Something typed here hasn't reached the backend yet. */
  unsaved: boolean;
  savedAt: string | null;
  /** What went wrong with the last thing they pressed. */
  problem: string | null;
  busy: boolean;
  /** Typing that couldn't be saved, because the form had moved on. */
  lost: { why: Lost; form: InterviewForm } | null;
};
type Lost = "taken_over" | "other_window" | "closed";

/** The backend doesn't keep the order things were typed in. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  );
}

/**
 * One person's screen of the interview room. The backend holds the record:
 * this asks it for changes, and saves what this person types as they go.
 *
 * What's typed is kept in memory until it's saved, and never in the browser's
 * storage, because it's about a candidate and the computer may be shared.
 */
export class InterviewRoom {
  private state: RoomState = {
    record: null,
    form: null,
    closed: null,
    connection: "ok",
    unsaved: false,
    savedAt: null,
    problem: null,
    busy: false,
    lost: null,
  };
  private readonly listeners = new Set<() => void>();
  private readonly path: string;

  /** Typed here and not saved yet, and the version of the form it changes. */
  private draft: InterviewForm | null = null;
  private draftOf = 0;
  /** Sent, but the answer never came, so it may or may not have been saved. */
  private unanswered: InterviewForm[] = [];

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private askTimer: ReturnType<typeof setTimeout> | null = null;
  private stayTimer: ReturnType<typeof setInterval> | null = null;
  /** Changes are sent one at a time, in order. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(interviewId: string) {
    this.path = `/assessor/interviews/${encodeURIComponent(interviewId)}`;
  }

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  start = () => {
    void this.ask();
    this.stayTimer = setInterval(
      () => void fetch("/api/auth/session", { cache: "no-store" }).catch(() => {}),
      STAY_SIGNED_IN_MS,
    );
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
    window.addEventListener("beforeunload", this.onBeforeUnload);
    return this.stop;
  };

  private stop = () => {
    if (this.askTimer) clearTimeout(this.askTimer);
    if (this.stayTimer) clearInterval(this.stayTimer);
    this.askTimer = this.stayTimer = null;
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    window.removeEventListener("beforeunload", this.onBeforeUnload);
    void this.saveNow();
  };

  /** Changes the form on this screen now, and saves it shortly after. */
  edit = (change: (form: InterviewForm) => InterviewForm) => {
    const { record, form } = this.state;
    if (!record || !form || !canType(record, record.me)) return;
    const next = change(form);
    if (next === form) return;
    if (!this.draft) this.draftOf = record.formVersion;
    this.draft = next;
    this.update({ form: next });
    this.saveSoon(SAVE_MS);
  };

  /** Does something other than typing, once everything typed is saved. */
  act = (
    path: string,
    { body, ...request }: Omit<InterviewRequest, "body" | "keepalive"> & {
      body?: unknown | ((record: InterviewRoomRecord) => unknown);
    } = {},
  ): Promise<boolean> => {
    this.update({ busy: true, problem: null });
    return this.enqueue(async () => {
      try {
        if (this.draft && !(await this.save())) {
          this.update({ problem: "Your last change isn't saved yet. Try again in a moment." });
          return false;
        }
        await interviewRequest(`${this.path}${path}`, {
          method: "POST",
          ...request,
          body: typeof body === "function" ? body(this.state.record!) : body,
        });
        await this.load();
        return true;
      } catch (problem) {
        this.noticed(problem);
        this.update({ problem: messageFrom(problem) });
        // It was probably refused because this screen is behind. The hiring
        // manager deciding doesn't count as a new version, so ask for it all.
        await this.load({ everything: true }).catch(() => {});
        return false;
      } finally {
        this.update({ busy: false });
      }
    });
  };

  /** Throws away what hasn't been saved, for going back to the original. */
  discardTyping = () => {
    this.draft = null;
    this.unanswered = [];
    if (this.state.record) this.update({ form: this.state.record.form });
  };

  closeProblem = () => this.update({ problem: null });
  closeLost = () => this.update({ lost: null });
  askNow = () => void this.ask();

  // --- Asking for changes ----------------------------------------------------

  private ask = async () => {
    if (this.askTimer) clearTimeout(this.askTimer);
    this.askTimer = null;
    try {
      await this.load();
    } catch (problem) {
      this.noticed(problem);
    }
    if (this.askTimer || !this.stayTimer || this.state.closed) return;
    this.askTimer = setTimeout(() => void this.ask(), document.hidden ? ASK_HIDDEN_MS : ASK_MS);
  };

  private load = async ({ everything = false } = {}) => {
    const known = everything ? undefined : this.state.record?.version;
    const record = await interviewRequest<InterviewRoomRecord | null>(
      `${this.path}${known ? `?after=${known}` : ""}`,
    );
    if (this.state.connection !== "ok") this.update({ connection: "ok" });
    if (record) this.show(record);
  };

  private show(record: InterviewRoomRecord) {
    const known = this.state.record;
    // Answers can arrive out of order.
    if (known && (record.version < known.version || record.formVersion < known.formVersion)) return;
    if (this.draft && !canType(record, record.me)) {
      this.lose(isOpen(record) ? "taken_over" : "closed", record);
    }
    this.update({ record, form: this.draft ?? record.form });
  }

  /** Keeps what couldn't be saved on screen, so it can be copied. */
  private lose(why: Lost, record: InterviewRoomRecord) {
    const form = this.draft!;
    this.draft = null;
    this.unanswered = [];
    if (!same(form, record.form)) this.update({ lost: { why, form } });
  }

  /** Works out what a failed request says about the connection. */
  private noticed(problem: unknown) {
    const status = problem instanceof InterviewRequestError ? problem.status : 0;
    if (status === 401) this.update({ connection: "signed_out" });
    else if (status === 0 || status >= 500 || status === 429) this.update({ connection: "lost" });
    else if (status === 403 || status === 404) {
      this.update({
        closed: this.state.record
          ? "You're not conducting this interview any more."
          : "This interview isn't here, or you're not conducting it.",
      });
    }
  }

  // --- Saving ----------------------------------------------------------------

  private saveSoon(wait: number) {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => void this.saveNow(), wait);
  }

  private saveNow = (): Promise<unknown> => {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.draft) return Promise.resolve();
    return this.enqueue(async () => {
      const saved = await this.save();
      if (this.draft && !this.state.closed) this.saveSoon(saved ? SAVE_MS : RETRY_MS);
    });
  };

  /** True once what had been typed when this was called is saved. */
  private save = async (): Promise<boolean> => {
    const form = this.draft;
    if (!form) return true;
    try {
      const { version, formVersion } = await interviewRequest<Versions>(`${this.path}/form`, {
        method: "PUT",
        body: { formVersion: this.draftOf, form },
      });
      this.unanswered = [];
      this.draftOf = formVersion;
      if (this.draft === form) this.draft = null;
      const record = this.state.record!;
      if (formVersion >= record.formVersion) {
        this.update({
          // If something else changed first, the next ask brings that too.
          record: { ...record, form, formVersion, version: version === record.version + 1 ? version : record.version },
          form: this.draft ?? form,
        });
      }
      this.update({ connection: "ok", savedAt: new Date().toISOString() });
      return true;
    } catch (problem) {
      const status = problem instanceof InterviewRequestError ? problem.status : 0;
      if (status !== 409) {
        // It may have been saved before the answer was lost.
        if ((status === 0 || status >= 500) && this.unanswered.at(-1) !== form) this.unanswered.push(form);
        this.noticed(problem);
        if (status === 400) this.update({ problem: messageFrom(problem) });
        return false;
      }
    }
    return this.catchUp();
  };

  /** The form has been saved by someone, or somewhere, else since. */
  private async catchUp(): Promise<boolean> {
    const sent = this.unanswered;
    try {
      const record = await interviewRequest<InterviewRoomRecord>(this.path);
      if (this.draft && canType(record, record.me)) {
        if (sent.some((form) => same(form, record.form))) {
          // It was this screen: the answer just never arrived.
          this.draftOf = record.formVersion;
          this.unanswered = [];
        } else {
          this.lose("other_window", record);
        }
      }
      this.show(record);
    } catch (problem) {
      this.noticed(problem);
      return false;
    }
    return this.draft ? this.save() : false;
  }

  // --- Leaving ---------------------------------------------------------------

  private onVisibility = () => {
    if (document.hidden) void this.saveNow();
    else if (this.askTimer) void this.ask();
  };

  /** The page is closing, so this can't wait its turn or for an answer. */
  private onPageHide = () => {
    const form = this.draft;
    if (!form) return;
    this.unanswered.push(form);
    void interviewRequest(`${this.path}/form`, {
      method: "PUT",
      body: { formVersion: this.draftOf, form },
      keepalive: true,
    }).catch(() => {});
  };

  private onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.draft) event.preventDefault();
  };

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const done = this.queue.then(work);
    this.queue = done.catch(() => {});
    return done;
  }

  private update(change: Partial<RoomState>) {
    this.state = { ...this.state, ...change, unsaved: this.draft !== null };
    this.listeners.forEach((listener) => listener());
  }
}

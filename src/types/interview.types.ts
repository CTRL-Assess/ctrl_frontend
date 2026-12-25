export type InterviewMethod = "teams" | "face_to_face" | "phone";

export type InterviewStatus =
  | "to_book"
  | "booked"
  | "no_show"
  | "submitted"
  | "correcting"
  | "cancelled";

/** Where someone is with an interview they were put on. */
export type AssessorStatus =
  | "asked"
  | "conducting"
  | "not_conducting"
  | "released"
  | "left"
  /** They were conducting it, but weren't there when it started. */
  | "absent";

/** One interview in an assessor's list. */
export type AssessorInterview = {
  id: string;
  status: InterviewStatus;
  method: InterviewMethod;
  startsAt: string;
  endsAt: string;
  candidateName: string;
  role: string;
  campaignTitle: string;
  location: string | null;
  myStatus: AssessorStatus;
  /** Names of everyone conducting it. */
  conducting: string[];
  /** Someone submitted the result, and this person hasn't answered yet. */
  waitingForMe: boolean;
};

/** What only the people on an interview may see. */
export type InterviewDetails = {
  joinUrl?: string;
  address?: string;
  phone?: string;
  /** What the candidate needs on the day. Never why. */
  adjustment?: string;
};

/** When an assessor is free for one campaign. */
export type AssessorAvailability = {
  /** How long that campaign's interviews are, and the gap after each. */
  minutes: number;
  gapMinutes: number;
  noticeHours: number;
  times: { id: string; startsAt: string; endsAt: string }[];
  /** Times the hiring manager put them down for, and who with. */
  named: { id: string; startsAt: string; endsAt: string; others: string[] }[];
};

/** A time a hiring manager added for candidates to book. */
export type InterviewTime = {
  id: string;
  startsAt: string;
  endsAt: string;
  /** Null when it's open to every assessor on the campaign. */
  assessors: { id: string; name: string }[] | null;
  /** How many interviews are booked in it. */
  booked: number;
};

/** A campaign's interview times, and when its assessors say they're free. */
export type InterviewTimes = {
  times: InterviewTime[];
  assessors: { id: string; name: string; free: { startsAt: string; endsAt: string }[] }[];
};

/** What was looked for, and what a strong or weak answer sounds like. */
export type FrameworkArea = {
  id: string;
  kind: "competency" | "value";
  title: string;
  positive: { id: string; text: string }[];
  negative: { id: string; text: string }[];
};

/** One version of CTRL's interview questions. */
export type QuestionSet = {
  areas: FrameworkArea[];
  questions: { id: string; areaId: string; text: string }[];
  /** Each area is scored from 1 up to this. */
  maxScore: number;
};

export type PassOrFail = "pass" | "fail";
export type InterviewResult = PassOrFail | "not_agreed";

export type InterviewAnswer = { ticks: string[]; noEvidence: boolean; notes: string };
export type AreaScore = { score: number | null; reason: string };

/** The form everyone conducting an interview shares. */
export type InterviewForm = {
  /** By question. */
  answers: Record<string, InterviewAnswer>;
  /** By competency or value. */
  scores: Record<string, AreaScore>;
  result: InterviewResult | null;
  resultReason: string;
};

/** What one assessor said about a result, on their own login. */
export type AssessorView = {
  agrees: boolean;
  result: PassOrFail;
  reason: string;
  at: string;
};

/** A result as it was handed in. */
export type SubmittedResult = {
  form: InterviewForm;
  submission: { id: string; by: string; at: string };
  /** By the ids in `people`. */
  views: Record<string, AssessorView>;
};

/** Everything about one interview, as the backend keeps it. */
export type InterviewRecord = {
  id: string;
  /** Goes up with every change, to anything here. */
  version: number;
  /** Goes up only when the form is saved. */
  formVersion: number;
  status: InterviewStatus;
  method: InterviewMethod;
  startsAt: string | null;
  endsAt: string | null;
  candidateName: string;
  campaign: { id: string; title: string };
  role: string;
  location: string | null;
  details: InterviewDetails;
  /** Null until CTRL has published some. */
  questions: (QuestionSet & { number: number }) | null;
  /** Everyone who was put on it, whether or not they still are. */
  people: {
    id: string;
    name: string;
    status: AssessorStatus;
    /** They're a hiring manager on the campaign too, so they also decide. */
    isManager?: boolean;
  }[];
  /** When someone said who was there and opened the form. Nobody can type before. */
  startedAt: string | null;
  /** Going ahead with one assessor, which a hiring manager has to allow. */
  alone: { askedAt: string | null; allowed: { at: string; by: string; reason: string } | null };
  hostId: string | null;
  typistId: string | null;
  form: InterviewForm;
  submission: SubmittedResult["submission"] | null;
  views: SubmittedResult["views"];
  /** Oldest first. The last is still open while the status is "correcting". */
  corrections: { by: string; at: string; reason: string; original: SubmittedResult }[];
  /** Once the hiring manager decides, nothing here can change. */
  decidedAt: string | null;
};

/** The same, for someone conducting it. `me` is their id in `people`. */
export type InterviewRoomRecord = InterviewRecord & { me: string };

/** The same, for the hiring manager. The assessors don't see the note. */
export type ManagerInterview = InterviewRecord & {
  /** The candidate can't make the times, or the one they booked. */
  changeRequest: { at: string; note: string } | null;
};

/** What a candidate sees of their own interview. Never the result, only that it's done. */
export type CandidateInterview = {
  id: string;
  status: "to_book" | "booked" | "missed" | "done";
  method: InterviewMethod;
  startsAt: string | null;
  endsAt: string | null;
  /** How long this campaign's interviews are. */
  minutes: number;
  role: string;
  organizationName: string;
  joinUrl: string | null;
  address: string | null;
  phone: string | null;
  /** They said they can't make the times, or the one they booked. */
  changeRequested: boolean;
};

/** Where a candidate is with their latest interview, for lists. */
export type InterviewProgress = {
  status: Exclude<InterviewStatus, "cancelled">;
  method: InterviewMethod;
  startsAt: string | null;
  changeRequested: boolean;
  /** Null until it's in, and while it's being corrected. */
  result: InterviewResult | null;
};

/** How long a campaign's interviews are, and how many times are free to book. */
export type InterviewSettings = { minutes: number; gapMinutes: number; freeTimes: number };

/** One published version of the questions, as CTRL sees it. */
export type PublishedQuestions = QuestionSet & {
  number: number;
  publishedAt: string;
  publishedBy: string | null;
};

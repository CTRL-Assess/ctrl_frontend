export type InterviewMethod = "teams" | "face_to_face" | "phone";

export type InterviewStatus =
  | "to_book"
  | "booked"
  | "no_show"
  | "submitted"
  | "correcting"
  | "cancelled";

/** Where someone is with an interview they were put on. */
export type AssessorStatus = "asked" | "conducting" | "not_conducting" | "released" | "left";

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
};

/** What an assessor needs before the day, once they're conducting it. */
export type InterviewPlan = {
  method: InterviewMethod;
  details: InterviewDetails;
};

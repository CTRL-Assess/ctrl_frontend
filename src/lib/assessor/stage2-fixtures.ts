/**
 * Prototype data for the Stage 2 (video interview) assessor portal.
 *
 * MADE-UP CONTENT ONLY. This repository is public, so CTRL's real questions,
 * indicators and scoring must never be added here. They will come from the
 * backend. The framework below follows the structure of the College of
 * Policing Competency and Values Framework, with question and indicator
 * wording written for this prototype.
 */

export type FrameworkArea = {
  id: string;
  kind: "value" | "competency";
  title: string;
  positive: { id: string; text: string }[];
  negative: { id: string; text: string }[];
};

export type InterviewQuestion = { id: string; areaId: string; text: string };

export type Stage2InterviewStatus = "scheduled" | "live" | "completed";

/** Chosen when the interview is booked, and can be switched on the day. */
export type InterviewMethod = "teams" | "face_to_face" | "phone";

export type Assessor = { id: string; name: string };

export type Stage2Interview = {
  id: string;
  candidate: { name: string; initials: string; phone: string };
  role: string;
  scheduledAt: string;
  status: Stage2InterviewStatus;
  method: InterviewMethod;
  teamsJoinUrl: string;
  location: string;
  questionIds: string[];
  /** Everyone who clicked "Conducting". One is enough. */
  assessorIds: string[];
  /** What the candidate needs on the day. Never the medical reason. */
  adjustment: string | null;
  /** Their assessment results, shown beside the interview and never mixed in. */
  report: { overall: number; assessments: { title: string; score: number }[] };
};

export const FRAMEWORK: FrameworkArea[] = [
  {
    id: "emotionally-aware",
    kind: "competency",
    title: "We are emotionally aware",
    positive: [
      { id: "ea-p1", text: "Recognised how the other person was feeling and said so" },
      { id: "ea-p2", text: "Adjusted tone or pace to calm the situation" },
      { id: "ea-p3", text: "Stayed composed under pressure and explained how" },
    ],
    negative: [
      { id: "ea-n1", text: "Dismissed or minimised the other person's feelings" },
      { id: "ea-n2", text: "Focused only on the task, not the person" },
    ],
  },
  {
    id: "take-ownership",
    kind: "competency",
    title: "We take ownership",
    positive: [
      { id: "to-p1", text: "Took personal responsibility for the outcome" },
      { id: "to-p2", text: "Followed the issue through to a conclusion" },
      { id: "to-p3", text: "Admitted a mistake and described what they changed" },
    ],
    negative: [
      { id: "to-n1", text: "Blamed others or circumstances" },
      { id: "to-n2", text: "Vague about their own role (“we” throughout)" },
    ],
  },
  {
    id: "collaborative",
    kind: "competency",
    title: "We are collaborative",
    positive: [
      { id: "co-p1", text: "Sought out and used others' views" },
      { id: "co-p2", text: "Shared information so others could act" },
    ],
    negative: [
      { id: "co-n1", text: "Worked in isolation when help was needed" },
      { id: "co-n2", text: "Undermined or ignored colleagues" },
    ],
  },
  {
    id: "analyse-critically",
    kind: "competency",
    title: "We analyse critically",
    positive: [
      { id: "ac-p1", text: "Identified the key facts quickly" },
      { id: "ac-p2", text: "Weighed risks and options before deciding" },
      { id: "ac-p3", text: "Explained the reasons for their decision" },
    ],
    negative: [
      { id: "ac-n1", text: "Made assumptions without checking" },
      { id: "ac-n2", text: "Missed an obvious risk" },
    ],
  },
  {
    id: "public-service",
    kind: "value",
    title: "Public service",
    positive: [
      { id: "ps-p1", text: "Put the needs of the public first" },
      { id: "ps-p2", text: "Kept the person informed and reassured" },
    ],
    negative: [
      { id: "ps-n1", text: "Prioritised convenience over the public's needs" },
    ],
  },
];

export const QUESTIONS: InterviewQuestion[] = [
  { id: "q1", areaId: "emotionally-aware", text: "Tell me about a time you had to stay calm while someone else was very distressed." },
  { id: "q2", areaId: "take-ownership", text: "Describe a situation where something went wrong and you took responsibility for putting it right." },
  { id: "q3", areaId: "collaborative", text: "Give an example of when you worked with others to solve a problem you couldn't solve alone." },
  { id: "q4", areaId: "analyse-critically", text: "Tell me about a time you had to make a quick decision with incomplete information." },
  { id: "q5", areaId: "public-service", text: "Tell me about a time you went out of your way to help a member of the public." },
];

const at = (now: Date, dayOffset: number, hour: number, minute = 0) => {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + dayOffset);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
};

export const ASSESSORS: Assessor[] = [
  { id: "alex", name: "Alex Morgan" },
  { id: "nadia", name: "Nadia Khan" },
  { id: "chris", name: "Chris Bell" },
];

const SHARED = {
  role: "Emergency Control Room Operator",
  teamsJoinUrl: "https://teams.microsoft.com/l/meetup-join/example",
  location: "Head office, Room 4",
  questionIds: QUESTIONS.map((question) => question.id),
};

const report = (callHandling: number, typing: number, judgement: number) => ({
  overall: Math.round((callHandling + typing + judgement) / 3),
  assessments: [
    { title: "Call handling", score: callHandling },
    { title: "Typing", score: typing },
    { title: "Judgement", score: judgement },
  ],
});

/** Call on the server and pass the result down, so both sides show the same day. */
export const listInterviews = (now = new Date()): Stage2Interview[] => [
  { ...SHARED, id: "int-1042", candidate: { name: "Daniel Okafor", initials: "DO", phone: "07700 900142" }, scheduledAt: at(now, 0, 10), status: "live", method: "teams", assessorIds: ["alex", "nadia"], adjustment: "Extra time to answer each question", report: report(82, 74, 78) },
  { ...SHARED, id: "int-1043", candidate: { name: "Amelia Hart", initials: "AH", phone: "07700 900143" }, scheduledAt: at(now, 0, 11, 30), status: "scheduled", method: "phone", assessorIds: ["alex"], adjustment: null, report: report(76, 88, 70) },
  { ...SHARED, id: "int-1044", candidate: { name: "Priya Shah", initials: "PS", phone: "07700 900144" }, scheduledAt: at(now, 0, 14), status: "scheduled", method: "face_to_face", assessorIds: ["alex", "nadia", "chris"], adjustment: null, report: report(69, 81, 84) },
  { ...SHARED, id: "int-1039", candidate: { name: "Jordan Rivera", initials: "JR", phone: "07700 900139" }, scheduledAt: at(now, -1, 15), status: "completed", method: "teams", assessorIds: ["alex", "nadia"], adjustment: null, report: report(85, 79, 73) },
];

export function getInterview(id: string) {
  return listInterviews().find((interview) => interview.id === id) ?? null;
}

export function getArea(id: string) {
  return FRAMEWORK.find((area) => area.id === id)!;
}

export function questionsFor(interview: Stage2Interview) {
  return interview.questionIds.map((id) => QUESTIONS.find((question) => question.id === id)!);
}

export function assessorName(id: string) {
  return ASSESSORS.find((assessor) => assessor.id === id)?.name ?? "Unknown assessor";
}

/** The competencies and values this interview covers, once each, in order. */
export function areasFor(interview: Stage2Interview) {
  return [...new Set(questionsFor(interview).map((question) => question.areaId))].map(getArea);
}

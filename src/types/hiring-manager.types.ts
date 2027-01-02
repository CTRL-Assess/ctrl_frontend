import type { AnotherGo } from "@/lib/hiring-manager/another-go";
import type { HiringStepRecord } from "@/lib/hiring-steps";
import type { InterviewProgress, ManagerInterview } from "@/types/interview.types";

export type HiringManagerCampaignListItem = {
  id: string;
  documentId?: string;
  name: string;
  role: string;
  /** Archived means deleted: hidden from every list. */
  status: "Draft" | "Live" | "Archived";
  deliveryMode: "In-person" | "Remote" | "Hybrid";
  candidateCount: number;
  sessions: number;
  assessmentStack: string[];
  assessmentSettings?: Record<string, unknown> | null;
  resolvedStackSummary?: HiringManagerResolvedStackSummary | null;
  nextMilestone: string;
  /** Helpers can't delete the campaign or choose helpers. */
  access?: "owner" | "helper" | null;
};

export type HiringManagerCampaignTeamMember = {
  membershipId: string;
  name: string;
  email: string;
};

export type HiringManagerCampaignTeam = {
  access: "owner" | "helper";
  /** Null if the owner has left and nobody has taken over yet. */
  owner: HiringManagerCampaignTeamMember | null;
  helpers: HiringManagerCampaignTeamMember[];
  /** Who the owner could add. Empty for helpers. */
  available: HiringManagerCampaignTeamMember[];
  /** Null until CTRL switches interviews on for this client. */
  interviews?: CampaignInterviews | null;
};

export type CampaignAssessor = {
  id: string;
  /** Who they are on an interview. Null until they accept their invitation. */
  membershipId: string | null;
  /** Null until they accept their invitation. */
  name: string | null;
  email: string;
  status: "active" | "invited" | "expired";
};

export type CampaignInterviews = {
  assessors: CampaignAssessor[];
  /** The client's other assessors, who can be added without an invitation. */
  available: { name: string; email: string }[];
};

export type AddedCampaignAssessor = {
  /** `invited`: they haven't accepted an invitation yet. */
  outcome: "added" | "invited";
  /** False if they were already on the campaign. */
  changed: boolean;
  /** Set only when an invitation was sent just now. */
  inviteAcceptUrl: string | null;
};

export type HiringManagerAssessmentResult = {
  campaignAssessmentId?: string;
  title?: string;
  weight?: number;
  id: string;
  assessment: string;
  score: string;
  numericScore: number | null;
  assessmentStatus?: string | null;
  passed?: boolean | null;
  completedAt?: string | null;
  wpm?: number | null;
  accuracy?: number | null;
  mistakeCount?: number | null;
  durationSeconds?: number | null;
  integrityScore?: number | null;
  integrityEventCount?: number | null;
  /** Server-enforced lockdown signals, reported apart from the score. */
  integritySignals?: {
    focusViolations: number;
    networkDrops: number;
    telemetryMissingMinutes: number;
    pageHiddenMinutes: number;
    flags: readonly string[];
  } | null;
  /** Why it stopped, and each other go they were given. Clients aren't sent these. */
  stoppedReason?: string | null;
  anotherGoes?: AnotherGo[];
  metrics?: Record<string, unknown> | null;
  rawData?: Record<string, any> | null;
};

export type HiringManagerSessionListItem = {
  id: string;
  documentId?: string;
  /** HM-defined assessment session name. */
  name: string;
  campaign: string;
  type: "In-person" | "Remote";
  status: "Upcoming" | "Live" | "Closed" | "Cancelled";
  date: string;
  startsAt?: string | null;
  location: string;
  candidateCount: number;
  candidateLimit: number;
  accessMode: string;
  accessValue: string;
  /** Shareable login→dashboard deep link; preferred after first code reveal. */
  joinUrl?: string | null;
  pendingInvites: Array<{
    id: string;
    email: string;
    inviteStatus: "invited" | "registered" | "started";
    candidateCode?: string;
    mode?: "in_person" | "remote";
  }>;
  candidates: Array<{
    id: string;
    name: string;
    email?: string;
    status?: string;
    inviteStatus?: "invited" | "registered" | "started" | null;
    hasStartedAssessment?: boolean;
    results: HiringManagerAssessmentResult[];
  }>;
};

export type HiringManagerRejectionEmail = {
  sentAt: string;
  status: "sending" | "sent" | "failed";
};

export type HiringManagerCampaignDetail = HiringManagerCampaignListItem & {
  /** Display string ("05 Nov 2026, 09:00"); see startsOn for comparisons. */
  startDate: string;
  /** Raw ISO campaign start; sessions cannot be scheduled before its day. */
  startsOn?: string | null;
  endDate: string;
  /** Raw ISO campaign end, or null when it runs until it's deleted. */
  endsOn?: string | null;
  location: string;
  /** The saved location, or null when none is set. */
  site?: string | null;
  /** How many candidates the hiring manager expects. */
  expectedCandidates?: number;
  /** Invited or part way through. */
  unfinishedCandidates?: number;
  /** Someone has started, so assessments and weights can't change. */
  assessmentsLocked?: boolean;
  /** The release each assessment uses, by assessment. */
  assessmentReleaseIds?: Record<string, string>;
  /** The pass mark each assessment was given. Null uses CTRL's own. */
  assessmentPassMarks?: Record<string, number | null>;
  linkedAssessmentSlugs: string[];
  assessmentSessions: HiringManagerSessionListItem[];
  /** Had joined, and have since been deleted for being too old. */
  deletedCandidates?: number;
  joinedCandidates: Array<{
    id: string;
    name: string;
    email?: string;
    status?: string;
    inviteStatus?: "invited" | "registered" | "started" | null;
    hmDecision?: "pending" | "approved" | "rejected" | null;
    /** Null while a rejected candidate hasn't been told. */
    rejectionEmail?: HiringManagerRejectionEmail | null;
    sharedCandidateDocumentId?: string | null;
    /** Where recruitment is with them, once they were passed on. */
    hiring?: HiringStepRecord | null;
    /** Null until they're sent to interview. */
    interview?: InterviewProgress | null;
    sessionName?: string;
    /** When their session starts, or the campaign if they aren't in one. */
    startsAt?: string;
    campaignId?: string;
    campaignName?: string;
    assessmentStack?: string[];
    results?: HiringManagerAssessmentResult[];
  }>;
};

export type HiringManagerResolvedStackItem = {
  documentId: string;
  slug: string;
  displayName: string;
  weight: number;
};

export type HiringManagerResolvedStackSummary = {
  assessments: HiringManagerResolvedStackItem[];
  weightsTotal: number;
  resolvedAt: string;
};

export type HiringManagerAssessmentSessionSummary = {
  documentId: string;
  name: string;
  startsAt: string | null;
};

export type HiringManagerCandidateReport = {
  sessionId: string;
  candidate: {
    documentId: string | null;
    name: string;
    email?: string;
  };
  campaign: {
    documentId: string;
    name: string;
    role: string;
    assessmentSettings?: Record<string, unknown> | null;
    resolvedStackSummary: HiringManagerResolvedStackSummary | null;
    assessmentStack: string[];
  };
  assessmentSession: HiringManagerAssessmentSessionSummary | null;
  results: HiringManagerAssessmentResult[];
  compositeScore: number | null;
  hmDecision: "pending" | "approved" | "rejected" | null;
  hmDecisionAt?: string | null;
  hmDecisionNote?: string | null;
  /** Where recruitment is with them, once they were passed on. */
  hiring?: HiringStepRecord | null;
  /** Whether anyone at the client can see candidates who are passed on. */
  hasRecruitment?: boolean;
  /** Whether CTRL lets hiring managers at this client email candidates they've rejected. */
  rejectionEmailsOn?: boolean;
  /** Oldest first. Null until CTRL switches interviews on for this client. */
  interviews?: ManagerInterview[] | null;
};

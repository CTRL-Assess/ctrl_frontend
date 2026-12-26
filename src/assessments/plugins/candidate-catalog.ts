import { Keyboard, ListOrdered, Phone, Scale, type LucideIcon } from "lucide-react";

import type { PlatformAssessmentSlug } from "@/lib/assessment-slug";

import { getAssessmentPagePath } from "./helpers";

export type CandidateAssessmentCatalogItem = {
  slug: PlatformAssessmentSlug;
  title: string;
  description: string;
  href: string;
  duration: string;
  icon: LucideIcon;
};

/** Lightweight assessment metadata for candidate portal surfaces (no test components). */
export const CANDIDATE_ASSESSMENT_CATALOG: CandidateAssessmentCatalogItem[] = [
  {
    slug: "call-simulation",
    title: "Simulated call",
    description:
      "One practice call and two assessed calls. Listen to each call and record the caller, system, intelligence and incident details.",
    href: getAssessmentPagePath("call-simulation"),
    duration: "15–20 minutes",
    icon: Phone,
  },
  {
    slug: "prioritisation",
    title: "Prioritisation judgement",
    description: "Rank incidents by urgency, seriousness, vulnerability, immediacy and possible risk.",
    href: getAssessmentPagePath("prioritisation"),
    duration: "35–45 minutes",
    icon: ListOrdered,
  },
  {
    slug: "situational-judgement",
    title: "Situational judgement",
    description: "Choose the most and least effective response to 20 workplace situations.",
    href: getAssessmentPagePath("situational-judgement"),
    duration: "30–40 minutes",
    icon: Scale,
  },
  {
    slug: "typing",
    title: "Typing",
    description: "Type three timed passages. We measure speed, accuracy and stability.",
    href: getAssessmentPagePath("typing"),
    duration: "7–10 minutes",
    icon: Keyboard,
  },
];

export const candidateAssessmentItems = CANDIDATE_ASSESSMENT_CATALOG.map((item) => ({
  slug: item.slug,
  icon: item.icon,
  title: item.title,
  description: item.description,
  href: item.href,
  duration: item.duration,
  status: "Available now" as const,
}));

export const completionLabels: Record<string, string> = Object.fromEntries(
  CANDIDATE_ASSESSMENT_CATALOG.map((item) => [item.slug, item.title]),
);

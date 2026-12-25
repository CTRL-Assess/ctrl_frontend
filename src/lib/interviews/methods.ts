import { MapPin, Phone, Video, type LucideIcon } from "lucide-react";
import type { InterviewMethod } from "@/types/interview.types";

export const INTERVIEW_METHODS: Record<InterviewMethod, { label: string; icon: LucideIcon }> = {
  teams: { label: "Microsoft Teams", icon: Video },
  face_to_face: { label: "Face to face", icon: MapPin },
  phone: { label: "Phone", icon: Phone },
};

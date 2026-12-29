import {
  candidateAssessmentItems,
  completionLabels,
} from "@/assessments/plugins/candidate-catalog";
import {
  Headphones,
  KeyRound,
  LifeBuoy,
  Lock,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export { candidateAssessmentItems, completionLabels };

export const candidateGuidanceItems: Array<{
  title: string;
  body: string;
  icon: LucideIcon;
}> = [
  {
    title: "How does my access code work?",
    body: "Enter your access code and your assessments are added to your account. You only need to enter it once, and there's nothing else to set up.",
    icon: KeyRound,
  },
  {
    title: "What if my session is locked?",
    body: "An in-person session can stay locked until an assessor unlocks it for you. If your assessment won't start, tell the assessor in the room. They can unlock it straight away.",
    icon: Lock,
  },
  {
    title: "What do I need for a remote or in-person session?",
    body: "You take remote assessments in your browser. You need a stable internet connection, and there's nothing to install. You take in-person assessments on a supervised device, and an assessor may need to unlock them before you start.",
    icon: MonitorSmartphone,
  },
  {
    title: "What if I've lost my access code?",
    body: "If you've lost your code, ask the hiring team who invited you. If you have it and it won't work, tell us on this page.",
    icon: RefreshCw,
  },
  {
    title: "What if something goes wrong during an assessment?",
    body: "If the page freezes or you lose your connection, don't keep refreshing. Raise a support request and tell us what happened. Your progress is saved securely, and support can help you carry on.",
    icon: LifeBuoy,
  },
  {
    title: "Who sees my answers?",
    body: "Your answers are sent securely, and the hiring team reviews them after you finish. Once you've submitted an assessment, there's nothing else to do.",
    icon: ShieldCheck,
  },
  {
    title: "Who can I talk to about the role?",
    body: "If you have a question about interviews, the role or your application, open your session in My assessments and choose Message the hiring team. They'll reply on the Support page, and we'll email you when they do.",
    icon: Headphones,
  },
];

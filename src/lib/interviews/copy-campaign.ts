import { interviewRequest } from "@/lib/interviews/client";
import { usableQuestions } from "@/lib/interviews/question-choice";
import type { CampaignQuestions, InterviewSettings } from "@/types/interview.types";

const pathFor = (campaignId: string, what: string) => `/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/${what}`;

/**
 * Gives a new campaign the interview length, gap and questions of another.
 * Gives back how many questions CTRL has since changed or taken out.
 */
export async function copyInterviewSetup(from: string, to: string): Promise<number> {
  const questions = async () => {
    const [{ set }, target] = await Promise.all([
      interviewRequest<CampaignQuestions>(pathFor(from, "interview-questions")),
      interviewRequest<CampaignQuestions>(pathFor(to, "interview-questions")),
    ]);
    if (!set) return 0;
    const { chosen, left } = usableQuestions(set, target.bank);
    if (chosen.questions.length) {
      await interviewRequest(pathFor(to, "interview-questions"), { method: "PUT", body: { chosen, replaces: target.set?.id ?? null } });
    }
    return left;
  };
  const settings = async () => {
    const { minutes, gapMinutes } = await interviewRequest<InterviewSettings>(pathFor(from, "interview-settings"));
    await interviewRequest(pathFor(to, "interview-settings"), { method: "PUT", body: { minutes, gapMinutes } });
  };
  // One failing doesn't stop the other from being saved.
  const [left, saved] = await Promise.allSettled([questions(), settings()]);
  if (left.status === "rejected") throw left.reason;
  if (saved.status === "rejected") throw saved.reason;
  return left.value;
}

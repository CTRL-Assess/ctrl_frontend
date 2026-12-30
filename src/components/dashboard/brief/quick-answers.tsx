import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";

/** Common questions, each opening its answer underneath. */
export function QuickAnswers({ title, answers }: { title: string; answers: readonly (readonly [question: string, answer: ReactNode])[] }) {
  return (
    <BriefCard aria-labelledby="answers">
      <BriefCardTitle id="answers">{title}</BriefCardTitle>
      <div className="mt-3 divide-y divide-border">
        {answers.map(([question, answer]) => (
          <details key={question} className="group py-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <p className="max-w-[46rem] pb-4 text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
    </BriefCard>
  );
}

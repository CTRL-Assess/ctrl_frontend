"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BriefCard, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { QuickAnswers } from "@/components/dashboard/brief/quick-answers";
import { MyTickets, useMyTickets } from "@/components/dashboard/client/portal/my-tickets";
import { SupportForm } from "@/components/dashboard/client/portal/support-form";
import { MyMessagePanel, MyMessages } from "@/components/dashboard/messages/my-messages";
import { useCandidatePortal } from "@/context/candidate-portal-provider";
import { isActiveStatus, pickPrioritySession } from "@/lib/candidate/portal";

const ANSWERS = [
  ["How does my access code work?", "Enter it once in My assessments, and your session is added to your account."],
  ["What if I've lost my access code?", "Ask the hiring team who invited you. If you have a code and it won't work, tell us on this page."],
  ["Why can't I start my assessment?", "It may not be time yet, or it may need unlocking. In person, the assessor in the room unlocks it. Online, your hiring team does. Your session in My assessments says which."],
  ["What do I need?", "Online, you need a desktop or laptop with a keyboard, a quiet place and a steady internet connection. Some assessments need headphones or speakers. You can't use a phone or tablet, and there's nothing to install. In person, you use a computer in the room."],
  ["What if something goes wrong during an assessment?", "Go back to My assessments. If it says Carry on, choose it straight away, as the time may still be running. If it says it stopped, message your hiring team, who can let you start again. If something isn't working, tell us on this page."],
  ["Who sees my answers?", "The hiring team for the role you applied for. They look at them after you finish, and there's nothing else you need to do."],
  ["Who can I ask about the role?", "Your hiring team. Choose Message the hiring team on this page or in your session. Their reply shows here, and we'll email you when it comes."],
] as const;

/** The form each address opens, so other pages and emails can link straight to it. */
const FORMS: Record<string, "problem" | "adjustment"> = { "new-ticket": "problem", "reasonable-adjustment": "adjustment" };

/** One way to get help, saying who it goes to, so CTRL and the hiring team aren't mixed up. */
function Choice({ title, to, children, action }: { title: string; to: string; children: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border py-5 last:border-b-0">
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
        <p className="text-[0.9375rem] text-muted-foreground">{children}</p>
        <p className="mt-1 text-[0.875rem] font-medium">Goes to {to}</p>
      </div>
      {action}
    </li>
  );
}

function SupportContent() {
  const router = useRouter();
  const pathname = usePathname();
  const action = useSearchParams().get("action") ?? "";
  const [form, setForm] = useState<"problem" | "adjustment" | null>(FORMS[action] ?? null);
  const mine = useMyTickets();
  const { applications } = useCandidatePortal();
  // Messages to the hiring team are about a session: the one they choose, or the one that needs them most.
  const [chosen, setChosen] = useState("");
  const [messaging, setMessaging] = useState(false);
  const session =
    applications.find(({ key }) => key === chosen) ??
    pickPrioritySession(applications.filter(({ status }) => isActiveStatus(status))) ??
    applications[0] ??
    null;

  useEffect(() => {
    if (FORMS[action]) setForm(FORMS[action]);
  }, [action]);

  // Closing takes the request out of the address, so a refresh doesn't open it again.
  const close = () => {
    setForm(null);
    if (action) router.replace(pathname);
  };

  return (
    <div className="grid max-w-[52rem] gap-8">
      <PageHeader title="Support" lead={mine.forYou ? `CTRL is waiting for your answer on ${mine.forYou === 1 ? "one thing" : `${mine.forYou} things`} you sent.` : undefined} />

      <BriefCard aria-label="Get help">
        <ul>
          <Choice
            title="Something isn't working"
            to="CTRL technical support"
            action={<button type="button" className={headerMainClass} onClick={() => setForm("problem")}>Tell us</button>}
          >
            You can&apos;t sign in, a page or assessment won&apos;t work, or your access code doesn&apos;t.
          </Choice>
          <Choice
            title="Ask for an adjustment"
            to="CTRL, who arrange it with your hiring team"
            action={<button type="button" className={headerQuietClass} onClick={() => setForm("adjustment")}>Ask for an adjustment</button>}
          >
            Such as extra time, another format or a screen reader. Ask before you start an assessment.
          </Choice>
          <Choice
            title="A question about the role or your application"
            to={session ? `your hiring team, about ${session.campaign}` : "your hiring team"}
            action={
              session ? (
                <button id="message-team" type="button" className={headerQuietClass} onClick={() => setMessaging(true)}>Message the hiring team</button>
              ) : (
                <span className="text-[0.9375rem] text-muted-foreground">Add your session first, in My assessments.</span>
              )
            }
          >
            Dates, interviews, the role or what happens next.
            {session && applications.length > 1 ? (
              <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <label htmlFor="message-session" className="font-medium text-foreground">Which session?</label>
                <select
                  id="message-session"
                  value={session.key}
                  onChange={(event) => setChosen(event.target.value)}
                  className="h-10 min-w-0 max-w-full rounded-lg border border-border bg-background px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {applications.map(({ key, campaign }) => <option key={key} value={key}>{campaign}</option>)}
                </select>
              </span>
            ) : null}
          </Choice>
        </ul>
      </BriefCard>

      {messaging && session ? <MyMessagePanel assignmentId={session.key} campaign={session.campaign} returnTo="message-team" onClose={() => setMessaging(false)} /> : null}

      <MyMessages />

      <MyTickets from={mine} title="What you've sent CTRL" problem="We couldn't load what you've sent CTRL." loading="Loading what you've sent…" nothing="Nothing yet" />

      <QuickAnswers title="Common questions" answers={ANSWERS} />

      {form ? <SupportForm key={form} kind={form} onClose={close} onSent={mine.reload} /> : null}
    </div>
  );
}

export default function SupportPage() {
  return (
    <Suspense fallback={<BriefLoading label="Loading support…" />}>
      <SupportContent />
    </Suspense>
  );
}

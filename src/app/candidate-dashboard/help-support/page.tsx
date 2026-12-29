"use client";

import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BriefCard, BriefCardTitle, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { candidateGuidanceItems } from "@/components/dashboard/candidate-dashboard-data";
import { CandidateTicketHistory } from "@/components/dashboard/candidate-ticket-history";
import { CreateTicketDialog } from "@/components/dashboard/create-ticket-dialog";
import { MyMessagePanel, MyMessages } from "@/components/dashboard/messages/my-messages";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useCandidatePortal } from "@/context/candidate-portal-provider";
import { isActiveStatus, pickPrioritySession } from "@/lib/candidate/portal";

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

function Question({ title, body }: { title: string; body: string }) {
  return (
    <li>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="min-h-10 w-full rounded-md py-2 text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{title}</button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-[1.25rem] font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-[0.9375rem] leading-relaxed">{body}</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function HelpSupportContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const action = searchParams.get("action");
  const [ticketOpen, setTicketOpen] = useState(() => action === "new-ticket");
  const [adjustmentOpen, setAdjustmentOpen] = useState(() => action === "reasonable-adjustment");
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0);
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
    if (action === "new-ticket") setTicketOpen(true);
    if (action === "reasonable-adjustment") setAdjustmentOpen(true);
  }, [action]);

  // Closing takes the request out of the address, so a refresh doesn't open it again.
  const closing = useCallback(
    (set: (open: boolean) => void) => (open: boolean) => {
      set(open);
      if (!open && action) router.replace(pathname);
    },
    [action, pathname, router],
  );
  const created = useCallback(() => setTicketRefreshKey((key) => key + 1), []);

  return (
    <div className="grid max-w-[52rem] gap-8">
      <PageHeader title="Support" />

      <BriefCard aria-label="Get help">
        <ul>
          <Choice
            title="Something isn't working"
            to="CTRL technical support"
            action={
              <CreateTicketDialog open={ticketOpen} onOpenChange={closing(setTicketOpen)} onSuccess={created}>
                <button type="button" className={headerMainClass}>Tell us</button>
              </CreateTicketDialog>
            }
          >
            You can&apos;t sign in, a page or assessment won&apos;t work, or your access code doesn&apos;t.
          </Choice>
          <Choice
            title="Ask for an adjustment"
            to="CTRL, who arrange it with your hiring team"
            action={
              <CreateTicketDialog
                open={adjustmentOpen}
                onOpenChange={closing(setAdjustmentOpen)}
                onSuccess={created}
                defaultCategory="reasonable_adjustment"
                defaultSubject="Reasonable adjustment request"
                descriptionHint="Tell us what you need for your assessment, such as extra time, screen reader support or another format."
              >
                <button type="button" className={headerQuietClass}>Ask for an adjustment</button>
              </CreateTicketDialog>
            }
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

      <CandidateTicketHistory refreshKey={ticketRefreshKey} />

      <BriefCard aria-labelledby="questions">
        <BriefCardTitle id="questions">Common questions</BriefCardTitle>
        <ul className="mt-2 grid gap-0.5">
          {candidateGuidanceItems.map(({ title, body }) => <Question key={title} title={title} body={body} />)}
        </ul>
      </BriefCard>
    </div>
  );
}

export default function HelpSupportPage() {
  return (
    <Suspense fallback={<BriefLoading label="Loading support…" />}>
      <HelpSupportContent />
    </Suspense>
  );
}

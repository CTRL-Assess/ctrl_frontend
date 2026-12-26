"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LifeBuoy, Ticket, Accessibility } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  CandidateEyebrow,
  CandidatePageHeader,
  CandidatePanel,
  CandidateSectionHeader,
} from "@/components/dashboard/candidate/candidate-portal-ui";
import { CreateTicketDialog } from "@/components/dashboard/create-ticket-dialog";
import { CandidateTicketHistory } from "@/components/dashboard/candidate-ticket-history";
import { candidateGuidanceItems } from "@/components/dashboard/candidate-dashboard-data";
import { portalIconWrapLgClass } from "@/components/dashboard/portal/portal-design-tokens";

function HelpSupportContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [ticketDialogOpen, setTicketDialogOpen] = useState(
    () => searchParams.get("action") === "new-ticket"
  );
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(
    () => searchParams.get("action") === "reasonable-adjustment"
  );
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0);

  useEffect(() => {
    if (searchParams.get("action") === "new-ticket") {
      setTicketDialogOpen(true);
    }
    if (searchParams.get("action") === "reasonable-adjustment") {
      setAdjustmentDialogOpen(true);
    }
  }, [searchParams]);

  const handleTicketDialogOpenChange = useCallback(
    (open: boolean) => {
      setTicketDialogOpen(open);
      if (!open && searchParams.get("action") === "new-ticket") {
        router.replace(pathname);
      }
    },
    [pathname, router, searchParams]
  );

  const handleTicketCreated = useCallback(() => {
    setTicketRefreshKey((key) => key + 1);
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <CandidatePageHeader
        eyebrow="Support"
        title="Support"
        description="Get help with the platform, or read the common questions. To message your hiring team, open your session in My assessments."
        icon={LifeBuoy}
      />

      <section className="space-y-4">
        <CandidateSectionHeader
          eyebrow="Get help"
          title="Platform support"
          description="We can help with problems on the platform. If you have a question about the role, dates or hiring process, open your session in My assessments and message the hiring team."
        />

        <div className="grid gap-4 lg:grid-cols-2">
        <CandidatePanel className="flex max-w-xl flex-col lg:max-w-none">
          <div className="flex flex-1 flex-col gap-4 p-6">
            <div className={portalIconWrapLgClass}>
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <CandidateEyebrow>Platform support</CandidateEyebrow>
              <h2 className="font-display text-lg font-semibold">Raise a support request</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Tell us if you can&apos;t sign in, a page or assessment isn&apos;t working, or your
                access code won&apos;t work. We&apos;ll look into it.
              </p>
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>· You get a ticket number, so you can follow it up</li>
              <li>· We can see which page you were on</li>
            </ul>
            <div className="mt-auto pt-2">
              <CreateTicketDialog
                open={ticketDialogOpen}
                onOpenChange={handleTicketDialogOpenChange}
                onSuccess={handleTicketCreated}
              >
                <Button className="h-10 w-full gap-2 rounded-xl font-semibold sm:w-auto">
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  Create support request
                </Button>
              </CreateTicketDialog>
            </div>
          </div>
        </CandidatePanel>

        <CandidatePanel className="flex flex-col">
          <div className="flex flex-1 flex-col gap-4 p-6">
            <div className={portalIconWrapLgClass}>
              <Accessibility className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <CandidateEyebrow>Equality Act</CandidateEyebrow>
              <h2 className="font-display text-lg font-semibold">Request a reasonable adjustment</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                You can ask for extra time, another format or assistive support. We&apos;ll work
                with the organisation that&apos;s recruiting you.
              </p>
            </div>
            <div className="mt-auto pt-2">
              <CreateTicketDialog
                open={adjustmentDialogOpen}
                onOpenChange={setAdjustmentDialogOpen}
                onSuccess={handleTicketCreated}
                defaultCategory="reasonable_adjustment"
                defaultSubject="Reasonable adjustment request"
                defaultDescription="Tell us what you need for your assessment, such as extra time, screen reader support or another format."
              >
                <Button variant="outline" className="h-10 w-full gap-2 rounded-xl font-semibold sm:w-auto">
                  <Accessibility className="h-4 w-4" aria-hidden="true" />
                  Request adjustment
                </Button>
              </CreateTicketDialog>
            </div>
          </div>
        </CandidatePanel>
        </div>
      </section>

      <CandidateTicketHistory refreshKey={ticketRefreshKey} />

      <CandidatePanel>
        <div className="space-y-1 border-b border-border/40 p-5">
          <CandidateEyebrow>Guidance</CandidateEyebrow>
          <h2 className="font-display text-base font-semibold">Common questions</h2>
          <p className="text-xs text-muted-foreground">
            Quick answers before you raise a ticket.
          </p>
        </div>
        <div className="p-5 pt-2">
          <Accordion type="single" collapsible className="w-full">
            {candidateGuidanceItems.map((item, index) => {
              const Icon = item.icon;
              return (
                <AccordionItem
                  key={item.title}
                  value={`guidance-${index}`}
                  className="border-border/40"
                >
                  <AccordionTrigger className="gap-3 text-left text-sm font-semibold hover:no-underline">
                    <span className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/55 bg-muted/40 text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      {item.title}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pl-11 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>
      </CandidatePanel>
    </div>
  );
}

function HelpSupportFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" aria-busy="true">
      <div className="h-28 animate-pulse rounded-2xl bg-muted/40" />
      <div className="h-56 max-w-xl animate-pulse rounded-2xl bg-muted/40" />
    </div>
  );
}

export default function HelpSupportPage() {
  return (
    <Suspense fallback={<HelpSupportFallback />}>
      <HelpSupportContent />
    </Suspense>
  );
}

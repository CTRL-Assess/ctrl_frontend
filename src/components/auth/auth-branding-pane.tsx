"use client";

import { memo } from "react";
import Link from "next/link";
import { CheckCircle } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

type AuthBrandingPaneProps = {
  /** @deprecated Unused: the pane follows the active theme tokens. */
  isLightTheme?: boolean;
  variant?: "login" | "join";
};

/** Static left pane, isolated from form state so typing does not re-render it. */
export const AuthBrandingPane = memo(function AuthBrandingPane({
  variant = "login",
}: AuthBrandingPaneProps) {
  const isJoin = variant === "join";

  return (
    <div className="hidden w-1/2 flex-col justify-between border-r border-border bg-muted/35 p-12 text-foreground lg:flex xl:p-16">
      <Link href="/" className="inline-block self-start" aria-label="CTRL home">
        <BrandLogo layout="horizontal" className="h-10 w-[4.5rem]" />
      </Link>

      <div className="max-w-lg">
        <p className="mb-4 text-sm font-semibold text-primary">
          {isJoin ? "Assessment session" : "Sign in"}
        </p>
        <h2 className="font-display text-4xl font-medium leading-[1.1] tracking-tight text-foreground xl:text-5xl">
          {isJoin ? (
            <>
              Join your <span className="text-primary">assessment.</span>
            </>
          ) : (
            <>
              Assessments for <span className="text-primary">hiring teams.</span>
            </>
          )}
        </h2>
        <ul className="mt-8 space-y-3.5">
          {(isJoin
            ? [
                "Codes last 24 hours",
                "Sign in once, then join your session",
                "Ask your hiring manager if you need a new code",
              ]
            : [
                "Everyone gets a portal for their role",
                "You can check the evidence behind each result",
                "You need an invitation to create an account",
              ]
          ).map((item) => (
            <li key={item} className="flex items-center gap-3 text-[15px] text-muted-foreground">
              <CheckCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <p className="max-w-lg text-base leading-7 text-muted-foreground">
        {isJoin
          ? "Have your code ready. You'll set up your account next, then open your assessment session."
          : "If you haven't had an invitation, ask your organisation's CTRL administrator."}
      </p>
    </div>
  );
});

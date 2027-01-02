"use client";

import { useEffect, useState } from "react";
import { LogIn } from "lucide-react";
import { ASK, RoleChoices } from "@/components/auth/role-choices";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { setOpensFirst, useMyRoles } from "@/lib/auth/my-roles";

/** Which portal opens when someone with several roles signs in. Only render it for them. */
export function OpensFirstPanel() {
  const { roles, opensFirst, load } = useMyRoles();
  const [saving, setSaving] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; problem?: boolean } | null>(null);

  useEffect(() => {
    load().catch((problem: Error) => setSaid({ text: problem.message, problem: true }));
  }, [load]);

  const save = async (value: string) => {
    setSaving(value);
    setSaid(null);
    try {
      await setOpensFirst(value === ASK ? null : value);
      setSaid({ text: "Saved." });
    } catch (problem) {
      setSaid({ text: (problem as Error).message, problem: true });
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card className="mt-6 rounded-2xl border border-border/80 bg-card shadow-sm">
      <CardHeader className="rounded-t-2xl border-b border-border/40 bg-muted/20">
        <CardTitle className="flex items-center gap-2.5 font-display text-xl font-bold">
          <LogIn className="h-5 w-5 text-primary" aria-hidden="true" />
          When you sign in
        </CardTitle>
        <CardDescription className="text-muted-foreground/90">You have more than one role. Choose which one opens first.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-6 sm:p-8">
        {roles.length > 0 ? (
          <RoleChoices label="What opens when you sign in" withAsk roles={roles} value={saving ?? opensFirst ?? ASK} disabled={saving !== null} onChange={(value) => void save(value)} />
        ) : said ? null : (
          <p role="status" className="text-sm text-muted-foreground">Loading your roles…</p>
        )}
        {said ? <p role={said.problem ? "alert" : "status"} className={said.problem ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{said.text}</p> : null}
      </CardContent>
    </Card>
  );
}

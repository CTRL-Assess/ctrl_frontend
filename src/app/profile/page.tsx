"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { UserProfileService } from "@/services/user-profile.service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  User,
  Shield,
  Heart,
  Mail,
  Phone,
  Building,
  Calendar,
  Save,
  RefreshCw,
  ArrowLeft,
  Download,
  Trash2,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import EqualityMonitoringForm from "@/components/auth/equality-monitoring-form";
import { EqualityMonitoringState, IUser } from "@/types";
import Link from "next/link";
import { TelInput } from "@/components/ui/telInput";
import { PortalMinimalShell } from "@/components/dashboard/portal/portal-minimal-shell";
import { AccountSecurityPanel } from "@/components/account/account-security-panel";
import {
  isAdminRole,
  roleSupportsTotp,
  routeForRole,
} from "@/lib/auth/role-model";
import {
  canAccessEqualityMonitoring,
  emailVerificationLabel,
  formatMemberSince,
} from "@/lib/profile-authority";
import { PortalStatusBadge } from "@/components/dashboard/portal/portal-data-ui";
import { useAuthStore } from "@/store/auth.store";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface ProfileData {
  firstName: string;
  lastName: string;
  email: string;
  organization: string;
  phone: string;
}

const profileTabListClass =
  "flex h-auto min-h-10 w-full flex-nowrap items-stretch justify-start gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1 no-scrollbar md:grid md:overflow-visible";

const profileTabTriggerClass =
  "shrink-0 min-w-0 rounded-lg px-2 py-2 text-center text-[11px] font-medium leading-tight whitespace-nowrap transition-[background-color,color,box-shadow] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-muted/50 sm:px-3 sm:text-xs md:w-full md:px-2 md:py-2.5 md:text-sm";

export default function ProfilePage() {
  const {
    user,
    updateProfile,
    isLoading: authLoading,
    isAuthenticated,
  } = useAuth();
  const { userProfile, setUserProfile } = useAuthStore();
  const [profileData, setProfileData] = useState<ProfileData>({
    firstName: "",
    lastName: "",
    email: "",
    organization: "",
    phone: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [accountFacts, setAccountFacts] = useState<{
    createdAt: string | Date | null;
    emailVerified: boolean | null;
  }>({ createdAt: null, emailVerified: null });
  const userIsAdmin = isAdminRole(user?.role);
  const canUseEqualityMonitoring = canAccessEqualityMonitoring(user?.role);
  const showPortalSecurity = roleSupportsTotp(user?.role);
  const profileTabCount =
    2 + (canUseEqualityMonitoring ? 1 : 0) + (showPortalSecurity ? 1 : 0);
  const profileTabsListClassName = cn(
    profileTabListClass,
    profileTabCount === 4
      ? "md:grid-cols-4"
      : profileTabCount === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-3",
  );
  const returnPath = user ? routeForRole(user.role) : "/dashboard";
  const verificationLabel = emailVerificationLabel(accountFacts.emailVerified);

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (requestedTab === "security") setActiveTab("security");
  }, []);

  // Load fresh profile from BFF (phone, privacy, equality fields)
  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      return;
    }

    let cancelled = false;

    const loadProfile = async () => {
      setIsProfileLoading(true);
      if (new URLSearchParams(window.location.search).get("enroll") === "1") {
        setIsProfileLoading(false);
        return;
      }
      const profile = await UserProfileService.getProfile();
      if (cancelled) return;

      if (profile) {
        // The auth store still carries the wider legacy public-user shape;
        // this endpoint intentionally returns the canonical profile subset.
        setUserProfile(profile as unknown as IUser);
        setProfileData({
          firstName: profile.firstName || "",
          lastName: profile.lastName || "",
          email: profile.email || "",
          organization: profile.organization || "",
          phone: profile.phone || "",
        });
        setAccountFacts({
          createdAt: profile.createdAt ?? null,
          emailVerified: profile.emailVerified ?? null,
        });
      }
      setIsProfileLoading(false);
    };

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, setUserProfile]);

  // Fallback when store/session updates before BFF fetch completes
  useEffect(() => {
    if (isProfileLoading) return;

    const source = userProfile || user;
    if (source) {
      setProfileData({
        firstName: source.firstName || "",
        lastName: source.lastName || "",
        email: source.email || "",
        organization: source.organization || "",
        phone: (source as IUser).phone || "",
      });
      setAccountFacts((current) => {
        if (current.createdAt !== null || current.emailVerified !== null) {
          return current;
        }
        return {
          createdAt: source.createdAt ?? null,
          emailVerified:
            typeof source.confirmed === "boolean" ? source.confirmed : null,
        };
      });
    }
  }, [userProfile, user, isProfileLoading]);

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      window.location.href = "/auth/login";
    }
  }, [authLoading, isAuthenticated]);

  const handleInputChange = (field: keyof ProfileData, value: string) => {
    setProfileData((prev) => ({ ...prev, [field]: value }));
    setHasUnsavedChanges(true);
  };

  const handleSaveProfile = async () => {
    try {
      setIsLoading(true);

      await updateProfile({
        firstName: profileData.firstName,
        lastName: profileData.lastName,
        phone: profileData.phone,
        // Note: Email updates might require additional verification
      });

      setHasUnsavedChanges(false);
      toast({
        title: "Profile saved",
        description: "Your changes have been saved.",
      });
    } catch (error: any) {
      toast({
        title: "Not saved",
        description:
          error.message || "We couldn't save your profile. Try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleEqualityMonitoringUpdate = async (
    data: EqualityMonitoringState
  ) => {
    try {
      setIsLoading(true);

      if (!user) {
        throw new Error("You're not signed in");
      }

      await updateProfile({
        equalityMonitoring: {
          ...data,
          _submittedAt: new Date().toISOString(),
        },
      });

      toast({
        title: "Equality monitoring saved",
        description:
          "Your answers have been saved.",
      });
    } catch (error: any) {
      toast({
        title: "Not saved",
        description:
          error.message ||
          "We couldn't save your answers. Try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleEqualityMonitoringSkip = async () => {
    try {
      const updated = await UserProfileService.dismissEqualityPrompt();
      setUserProfile(updated as unknown as IUser);
      toast({
        title: "Reminder turned off",
        description:
          "We won't ask again. You can still fill in equality monitoring from your profile.",
      });
    } catch (error: unknown) {
      toast({
        title: "We couldn't turn off the reminder",
        description:
          error instanceof Error ? error.message : "Try again.",
        variant: "destructive",
      });
    }
  };

  const handleDataExport = async () => {
    try {
      setIsExporting(true);
      await UserProfileService.downloadDataExport();
      toast({
        title: "Export ready",
        description: "Your data has been downloaded.",
      });
    } catch (error: unknown) {
      toast({
        title: "Export failed",
        description:
          error instanceof Error ? error.message : "We couldn't export your data.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleErasureRequest = async () => {
    try {
      setIsErasing(true);
      const result = await UserProfileService.requestErasure();
      toast({
        title:
          result.data.status === "completed"
            ? "Account closed"
            : "Deletion request received",
        description: result.data.message,
      });
      if (result.data.status === "completed") {
        window.location.href = "/auth/login";
      }
    } catch (error: unknown) {
      toast({
        title: "That didn't work",
        description:
          error instanceof Error ? error.message : "We couldn't process your request.",
        variant: "destructive",
      });
    } finally {
      setIsErasing(false);
    }
  };

  if (authLoading || isProfileLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-muted-foreground">Taking you to sign in…</p>
        </div>
      </div>
    );
  }

  return (
    <PortalMinimalShell
      homeHref={returnPath}
      title="Profile"
      subtitle="Your details, privacy and security"
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-6 py-4">
        <div className="flex items-center justify-between">
          <Link
            href={returnPath}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors py-1 focus-visible:outline-none focus-visible:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to {userIsAdmin ? "admin" : "dashboard"}
          </Link>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className={profileTabsListClassName}>
            <TabsTrigger value="profile" className={profileTabTriggerClass}>
              Your details
            </TabsTrigger>
            {canUseEqualityMonitoring ? (
              <TabsTrigger value="equality" className={profileTabTriggerClass}>
                Equality monitoring
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="privacy" className={profileTabTriggerClass}>
              Privacy
            </TabsTrigger>
            {showPortalSecurity ? (
              <TabsTrigger value="security" className={profileTabTriggerClass}>
                Security
              </TabsTrigger>
            ) : null}
          </TabsList>

          {/* Profile Information Tab */}
          <TabsContent value="profile" className="focus-visible:outline-none">
            <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
              <CardHeader className="border-b border-border/40 bg-muted/20 rounded-t-2xl">
                <CardTitle className="flex items-center gap-2.5 text-xl font-bold font-display">
                  <User className="h-5 w-5 text-primary" />
                  About you
                </CardTitle>
                <CardDescription className="text-muted-foreground/90">
                  Change your name or phone number.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 p-6 sm:p-8">
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName" className="text-sm font-semibold">First name *</Label>
                    <Input
                      id="firstName"
                      value={profileData.firstName}
                      onChange={(e) =>
                        handleInputChange("firstName", e.target.value)
                      }
                      placeholder="Enter your first name"
                      className="rounded-xl border-border/70 focus-visible:ring-primary"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lastName" className="text-sm font-semibold">Last name *</Label>
                    <Input
                      id="lastName"
                      value={profileData.lastName}
                      onChange={(e) =>
                        handleInputChange("lastName", e.target.value)
                      }
                      placeholder="Enter your last name"
                      className="rounded-xl border-border/70 focus-visible:ring-primary"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-semibold">Email address</Label>
                  <Input
                    id="email"
                    type="email"
                    value={profileData.email}
                    disabled // Email changes require special handling
                    placeholder="your.email@example.com"
                    className="rounded-xl bg-muted/50 border-border/70 text-muted-foreground"
                  />
                  <p className="text-xs text-muted-foreground/85">
                    Contact support to change your email address
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="organization" className="text-sm font-semibold">Organisation</Label>
                  <div className="relative flex items-center">
                    <Building className="absolute left-3.5 h-[18px] w-[18px] text-muted-foreground/80 pointer-events-none" />
                    <Input
                      id="organization"
                      value={profileData.organization}
                      readOnly
                      disabled
                      aria-describedby="organization-authority"
                      placeholder="Not part of an organisation"
                      className="pl-10 rounded-xl bg-muted/35 text-muted-foreground"
                    />
                  </div>
                  <p id="organization-authority" className="text-xs text-muted-foreground">
                    This is set by your account, so you can&apos;t change it here.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-sm font-semibold">Phone number (optional)</Label>
                  <TelInput
                    id="phone"
                    name="phone"
                    value={profileData.phone}
                    placeholder="Enter your phone number"
                    onValueChange={(number, isValid) => {
                      handleInputChange("phone", number);
                    }}
                    initialCountry="us"
                    nationalMode={false}
                    separateDialCode={true}
                    className="w-full"
                  />
                </div>

                <Separator className="my-6" />

                <div className="space-y-4 rounded-xl border border-border/60 bg-muted/30 p-5">
                  <div className="flex items-center justify-between border-b border-border/40 pb-3">
                    <div>
                      <h3 className="font-bold text-foreground">Account</h3>
                      <p className="text-xs text-muted-foreground">
                        Your role on CTRL
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-primary" />
                      <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 capitalize font-semibold rounded-lg px-2.5 py-0.5">
                        {user?.role || "Candidate"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid gap-3 text-sm pt-1">
                    <div className="flex items-center gap-2.5 text-muted-foreground">
                      <Calendar className="h-[18px] w-[18px] text-primary/70" />
                      <span>
                        Member since: <span className="font-medium text-foreground">{formatMemberSince(accountFacts.createdAt)}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-muted-foreground">
                      <Mail className="h-[18px] w-[18px] text-primary/70" />
                      <span className="flex items-center gap-1.5">
                        Email verified:{" "}
                        <PortalStatusBadge
                          label={verificationLabel}
                          tone={
                            accountFacts.emailVerified === true
                              ? "complete"
                              : accountFacts.emailVerified === false
                                ? "attention"
                                : "neutral"
                          }
                        />
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    onClick={handleSaveProfile}
                    disabled={!hasUnsavedChanges || isLoading}
                    className="bg-primary hover:bg-primary/95 text-primary-foreground shadow-md shadow-primary/20 flex items-center gap-2 rounded-xl px-5"
                  >
                    {isLoading ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save changes
                  </Button>

                  {hasUnsavedChanges && (
                    <Button
                      variant="outline"
                      className="rounded-xl px-5"
                      onClick={() => {
                        const source = userProfile || user;
                        if (source) {
                          setProfileData({
                            firstName: source.firstName || "",
                            lastName: source.lastName || "",
                            email: source.email || "",
                            organization: source.organization || "",
                            phone: (source as IUser).phone || "",
                          });
                          setHasUnsavedChanges(false);
                        }
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Equality Monitoring Tab */}
          {canUseEqualityMonitoring ? (
            <TabsContent value="equality" className="focus-visible:outline-none">
            <Card className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
              <CardHeader className="border-b border-border/40 bg-muted/20">
                <CardTitle className="flex items-center gap-2.5 text-xl font-bold font-display">
                  <Heart className="h-5 w-5 text-primary" />
                  Equality and diversity monitoring
                </CardTitle>
                <CardDescription className="text-muted-foreground/90">
                  Your answers help us make sure CTRL is accessible and fair to everyone.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 sm:p-8">
                <EqualityMonitoringForm
                  onComplete={handleEqualityMonitoringUpdate}
                  onSkip={handleEqualityMonitoringSkip}
                  isLoading={isLoading}
                  inline={true}
                />
              </CardContent>
            </Card>
            </TabsContent>
          ) : null}

          {/* Privacy Settings Tab */}
          <TabsContent value="privacy" className="focus-visible:outline-none">
            <Card className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
              <CardHeader className="border-b border-border/40 bg-muted/20">
                <CardTitle className="flex items-center gap-2.5 text-xl font-bold font-display">
                  <Shield className="h-5 w-5 text-primary" />
                  Privacy
                </CardTitle>
                <CardDescription className="text-muted-foreground/90">
                  See and change your privacy choices.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 p-6 sm:p-8">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-5">
                  <h3 className="font-bold text-foreground mb-3">
                    Your privacy choices
                  </h3>
                  <div className="space-y-2.5 text-sm text-muted-foreground">
                    <p className="flex items-center gap-2">
                      <span aria-hidden="true" className="font-bold text-success">
                        ✓
                      </span>{" "}
                      Privacy notice{" "}
                      {userProfile?.privacyConsent || userProfile?.agreeToDataPrivacyPolicy
                        ? "acknowledged"
                        : "no record that you've read it"}
                    </p>
                    <p className="text-xs">
                      The recruiting organisation is responsible for having a lawful basis to use
                      your assessment data, under its data processing agreement with CTRL. This
                      doesn&apos;t rely on your consent.
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="text-primary font-bold">•</span> Marketing communications:{" "}
                      <Badge variant="outline" className="ml-1 bg-background text-xs py-0 px-2 rounded-md">
                        {userProfile?.agreeToMarketing ?? user?.agreeToMarketing
                          ? "Enabled"
                          : "Disabled"}
                      </Badge>
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-bold text-base">Your data</h3>
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between p-4 border border-border/60 rounded-xl bg-muted/10 hover:bg-muted/20 transition-colors">
                      <div className="mr-4">
                        <p className="font-semibold text-sm">Download my data</p>
                        <p className="text-xs text-muted-foreground">
                          Get a copy of your account data from the platform
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-lg shrink-0"
                        onClick={() => void handleDataExport()}
                        disabled={isExporting}
                      >
                        <Download className="mr-2 h-4 w-4" />
                        {isExporting ? "Making…" : "Download"}
                      </Button>
                    </div>

                    <div className="flex items-center justify-between p-4 border border-border/60 rounded-xl bg-destructive/5 hover:bg-destructive/10 transition-colors border-destructive/20">
                      <div className="mr-4">
                        <p className="font-semibold text-sm text-destructive">Delete my account</p>
                        <p className="text-xs text-muted-foreground">
                          Ask us and the recruiting organisation to delete the personal data that
                          can be deleted
                        </p>
                      </div>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="rounded-lg bg-destructive hover:bg-destructive/90 shrink-0"
                            disabled={isErasing}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            {isErasing ? "Processing…" : "Delete account"}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Ask to delete your account?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This closes your account and removes the details that identify you,
                              where possible. If the recruiting organisation has a lawful basis, it
                              may keep assessment records in a form that doesn&apos;t directly
                              identify you. If you&apos;re an admin for an organisation, someone
                              reviews your request within 30 days.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-destructive hover:bg-destructive/90"
                              onClick={() => void handleErasureRequest()}
                            >
                              Yes, delete my account
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border/60 bg-muted/30 p-5">
                  <h4 className="font-bold text-sm text-foreground mb-3">
                    How long we keep things
                  </h4>
                  <ul className="text-xs text-muted-foreground space-y-2">
                    <li className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">•</span>
                      <span>The recruiting organisation&apos;s retention schedule sets how long assessment records are kept.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">•</span>
                      <span>Equality monitoring answers that could identify you are removed after 12 months.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">•</span>
                      <span>You can change your marketing choice, and ask the privacy team about your equality monitoring answers.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">•</span>
                      <span>We deal with deletion requests within 30 days.</span>
                    </li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {showPortalSecurity ? (
            <TabsContent value="security" className="focus-visible:outline-none">
              <AccountSecurityPanel continueHref={returnPath} />
            </TabsContent>
          ) : null}
        </Tabs>
      </div>
    </PortalMinimalShell>
  );
}

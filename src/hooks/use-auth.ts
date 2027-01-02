import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthAPI } from '@/services/auth-api';
import { IUser } from '@/types/users.types';
import { UserProfileService } from '@/services/user-profile.service';
import { isFirebaseAuthProvider } from '@/lib/auth/auth-provider';
import { resolveAppRole, routeForRole } from '@/lib/auth/role-model';
import { clearClientSessionCache, getClientSession, primeClientSession, type ClientAuthSession } from '@/lib/auth/client-session';
import { useAuthStore } from '@/store/auth.store';
import {
    claimSessionAccessCodeWithCookie,
    completeFirebaseTotpLogin,
    loginWithFirebase,
    logoutFirebaseBrowserSession,
} from '@/lib/firebase-auth-browser';
import { useMyRoles } from '@/lib/auth/my-roles';
import { invalidatePortalCache } from '@/lib/portal-fetch-cache';
import { readPendingSessionJoin } from '@/lib/pending-session-join';
import { safeCallbackPath } from '@/lib/auth/safe-callback-path';

const useFirebaseAuthentication = isFirebaseAuthProvider();

/** Same-origin relative path only — blocks open redirects via callbackUrl. */
function safeCallbackPathFromLocation(): string | null {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('callbackUrl');
    return safeCallbackPath(raw);
}

async function claimPendingJoinIfPresent(): Promise<string | null> {
    const pending = readPendingSessionJoin();
    if (!pending) return null;
    const claimed = await claimSessionAccessCodeWithCookie({
        accessCode: pending.accessCode,
        displayName: pending.displayName,
    });
    return claimed.redirectPath;
}

function provisioningRedirectForPendingJoin(redirectPath: string): string {
    const pending = readPendingSessionJoin();
    if (pending && redirectPath === '/auth/accept-invitation') {
        return '/join?verified=1';
    }
    return redirectPath;
}

function invitationAcceptanceDestination(defaultRedirectPath: string): string {
    const currentQuery = new URLSearchParams(window.location.search);
    const callbackPath = safeCallbackPathFromLocation();
    const callbackUrl = callbackPath
        ? new URL(callbackPath, window.location.origin)
        : null;
    const preferCallback =
        callbackUrl?.pathname === '/auth/accept-invitation' ? callbackPath! : defaultRedirectPath;
    const destinationPath = provisioningRedirectForPendingJoin(preferCallback);
    const destination = new URL(destinationPath, window.location.origin);
    if (destination.pathname === '/auth/accept-invitation') {
        const invitationToken =
            currentQuery.get('token') ??
            currentQuery.get('invitation') ??
            callbackUrl?.searchParams.get('token');
        const invitationType =
            currentQuery.get('type') ?? callbackUrl?.searchParams.get('type');
        const invitationEmail =
            currentQuery.get('email') ?? callbackUrl?.searchParams.get('email');
        if (invitationToken) destination.searchParams.set('token', invitationToken);
        if (invitationType) destination.searchParams.set('type', invitationType);
        if (invitationEmail) destination.searchParams.set('email', invitationEmail);
    }
    return `${destination.pathname}${destination.search}`;
}

export function useAuth() {
    const [session, setSession] = useState<ClientAuthSession>(null);
    const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading');
    const router = useRouter();
    const { setUserProfile, clearUserProfile, userProfile } = useAuthStore();

    const isLoading = status === 'loading';
    const isAuthenticated = status === 'authenticated';
    const user = session?.user;

    const loadSession = useCallback(async (options?: { force?: boolean }) => {
        const nextSession = await getClientSession({ force: options?.force });
        const hasUser = !!nextSession?.user;

        setSession(hasUser ? nextSession : null);
        setStatus(hasUser ? 'authenticated' : 'unauthenticated');
        return hasUser ? nextSession : null;
    }, []);

    useEffect(() => {
        loadSession();
    }, [loadSession]);

    // Public helper function to route users based on their role
    const routeByRole = (userRole?: string) => {
        router.push(routeForRole(userRole));
    };

    // Helper function to check if user profile is complete
    const isProfileComplete = (userData?: any) => {
        if (!userData) return false;

        // For non-candidates, profile is always considered complete
        if (resolveAppRole(userData.role) !== 'candidate') {
            return true;
        }

        // Completed survey, or explicit dismissal (skip without completed: true)
        if (userData.hasCompletedEqualityMonitoring === true) return true;
        if (userData.equalityPromptDismissedAt) return true;
        return userData.equalityMonitoring?.completed === true;
    };

    // Helper function to route user after login based on role and profile
    const routeAfterLogin = (userData?: any) => {
        router.push(routeForRole(userData?.role));
    };

    const login = async (email: string, password: string) => {
        const LOGIN_TIMEOUT_MS = 30_000;

        try {
            clearUserProfile();
            clearClientSessionCache();
            setSession(null);
            setStatus('loading');

            if (useFirebaseAuthentication) {
                const result = await loginWithFirebase(email, password);
                if (result.requiresTotp) {
                    setStatus('unauthenticated');
                    return { success: true, requiresTotp: true };
                }
                if (result.session.provisioningRequired) {
                    setStatus('unauthenticated');
                    if (result.session.redirectPath === '/auth/bootstrap') {
                        return {
                            success: true,
                            provisioningRequired: true,
                            bootstrapRequired: true,
                            bootstrapStatus: result.session.bootstrapStatus,
                            redirectPath: result.session.redirectPath,
                        };
                    }
                    // Client navigation preserves Firebase's deliberately
                    // in-memory user while bootstrap/enrolment is completed.
                    router.push(
                        invitationAcceptanceDestination(result.session.redirectPath),
                    );
                    return { success: true, provisioningRequired: true };
                }

                // The full session, so the name and role are right straight away.
                await loadSession({ force: true });
                if (result.session.user.portalRole === 'candidate') {
                    const claimedPath = await claimPendingJoinIfPresent().catch(() => null);
                    if (claimedPath) {
                        window.location.assign(claimedPath);
                        return { success: true };
                    }
                }
                router.push(safeCallbackPathFromLocation() ?? result.session.redirectPath);
                return { success: true };
            }

            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    Accept: 'application/json',
                },
                body: new URLSearchParams({
                    email,
                    password,
                }),
                credentials: 'same-origin',
                signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS),
            });

            const body = await response.json().catch(() => ({}));

            if (!response.ok) {
                if (response.status === 429) {
                    throw new Error(
                        body.error ?? "You've tried to sign in too many times. Try again later."
                    );
                }
                if (response.status === 503) {
                    throw new Error(
                        body.error ??
                            "Sign-in isn't working at the moment. Try again shortly."
                    );
                }
                throw new Error(body.error ?? "That email or password isn't right.");
            }

            if (body.data?.requiresTotp) {
                // Keep session bootstrap idle — password step succeeded but session is not established yet.
                setStatus('unauthenticated');
                return {
                    success: true,
                    requiresTotp: true,
                    redirectPath: body.data?.redirectPath as string | undefined,
                };
            }

            const userData = body.data?.user;
            const redirectPath = body.data?.redirectPath as string | undefined;

            if (userData) {
                const nextSession: ClientAuthSession = {
                    user: userData,
                    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                };
                primeClientSession(nextSession);
                setSession(nextSession);
                setStatus('authenticated');
                setUserProfile(userData as IUser);
                const destination =
                    safeCallbackPathFromLocation() ||
                    redirectPath ||
                    routeForRole(userData.role);
                // Hard navigation ensures middleware sees the new session cookie.
                window.location.assign(destination);
            } else if (redirectPath) {
                window.location.assign(safeCallbackPathFromLocation() || redirectPath);
            } else {
                const freshSession = await getClientSession({ force: true });
                if (freshSession?.user) {
                    setSession(freshSession);
                    setStatus('authenticated');
                    window.location.assign(routeForRole(freshSession.user.role));
                } else {
                    throw new Error("That email or password isn't right.");
                }
            }

            return { success: true };
        } catch (error) {
            console.error('Login error:', error);
            setStatus('unauthenticated');
            if (
                error instanceof Error &&
                (error.name === 'TimeoutError' || error.name === 'AbortError')
            ) {
                throw new Error(
                    'Sign-in took too long. Check your connection and try again.'
                );
            }
            throw error;
        }
    };

    const verifyTotpLogin = async (code: string) => {
        try {
            setStatus('loading');
            if (useFirebaseAuthentication) {
                const result = await completeFirebaseTotpLogin(code);
                if (result.requiresTotp) {
                    throw new Error("You need to confirm it's you");
                }
                if (result.session.provisioningRequired) {
                    setStatus('unauthenticated');
                    if (result.session.redirectPath === '/auth/bootstrap') {
                        return {
                            success: true,
                            provisioningRequired: true,
                            bootstrapRequired: true,
                            bootstrapStatus: result.session.bootstrapStatus,
                            redirectPath: result.session.redirectPath,
                        };
                    }
                    router.push(
                        invitationAcceptanceDestination(result.session.redirectPath),
                    );
                    return { success: true, provisioningRequired: true };
                }
                // The full session, so the name and role are right straight away.
                await loadSession({ force: true });
                if (result.session.user.portalRole === 'candidate') {
                    const claimedPath = await claimPendingJoinIfPresent().catch(() => null);
                    if (claimedPath) {
                        window.location.assign(claimedPath);
                        return { success: true };
                    }
                }
                router.push(safeCallbackPathFromLocation() ?? result.session.redirectPath);
                return { success: true };
            }

            throw new Error("You can't use an authenticator code here");
        } catch (error) {
            setStatus('unauthenticated');
            throw error;
        }
    };

    const register = async (userData: Partial<IUser>) => {
        try {
            if (useFirebaseAuthentication) {
                throw new Error(
                    'You need an invitation to create an account.'
                );
            }

            console.log('🚀 Starting registration process...');

            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(userData),
                credentials: 'same-origin',
            });

            const result = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(result?.error || 'Registration failed');
            }

            const registeredUser = result?.data?.user;

            if (!registeredUser) {
                throw new Error('Registration failed - invalid response from server');
            }

            setUserProfile(registeredUser as IUser);
            await loadSession({ force: true });
            routeAfterLogin(registeredUser);

            return { success: true, user: registeredUser };
        } catch (error: any) {
            console.error('❌ Registration error:', error);
            throw error;
        }
    };

    const logout = async () => {
        try {
            clearUserProfile();
            clearClientSessionCache();
            // The next person to sign in on this tab mustn't see this one's data.
            invalidatePortalCache();
            useMyRoles.getState().forget();
            setSession(null);
            setStatus('unauthenticated');

            if (useFirebaseAuthentication) {
                await logoutFirebaseBrowserSession();
            }
            await fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
            });

            router.replace('/');
        } catch (error) {
            console.error('Logout error:', error);
        }
    };

    const updateProfile = async (updateData: Partial<IUser>) => {
        try {
            if (!user?.id && !session?.user?.id) {
                throw new Error("You're not signed in");
            }

            const updatedProfile = await UserProfileService.updateProfile(updateData);

            const mergedUser = {
                ...(userProfile ?? user ?? {}),
                ...updatedProfile,
            } as IUser;

            setUserProfile(mergedUser);

            if (session?.user) {
                const nextSession: ClientAuthSession = {
                    ...session,
                    user: {
                        ...session.user,
                        firstName: updatedProfile.firstName ?? session.user.firstName,
                        lastName: updatedProfile.lastName ?? session.user.lastName,
                        organization: updatedProfile.organization ?? session.user.organization,
                        phone: updatedProfile.phone ?? session.user.phone,
                        agreeToMarketing:
                            updatedProfile.agreeToMarketing ?? session.user.agreeToMarketing,
                        equalityMonitoring:
                            updatedProfile.equalityMonitoring ?? session.user.equalityMonitoring,
                    },
                };
                primeClientSession(nextSession);
                setSession(nextSession);
            }

            return mergedUser;
        } catch (error) {
            console.error('Profile update error:', error);
            throw error;
        }
    };

    return {
        // Session data
        user,
        isLoading,
        isAuthenticated,
        session,

        // Auth methods
        login,
        verifyTotpLogin,
        register,
        logout,
        updateProfile,
        routeByRole,
        routeAfterLogin,
        isProfileComplete,

        // Direct access to AuthAPI methods for advanced use cases
        forgotPassword: AuthAPI.forgotPassword,
        resetPassword: AuthAPI.resetPassword,
    };
}

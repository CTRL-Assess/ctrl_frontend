import { FirebaseError } from "firebase/app";

/**
 * User-facing text for sign-in and account errors. The identity provider is
 * an implementation detail: its name and raw error codes never reach users.
 */
export function friendlyAuthError(error: unknown, fallback: string): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "That email or password isn't right.";
      case "auth/weak-password":
        return "Choose a stronger password with at least 12 characters.";
      case "auth/too-many-requests":
        return "You've tried too many times. Wait a moment, then try again.";
      case "auth/network-request-failed":
        return "We couldn't connect. Check your connection and try again.";
      case "auth/user-disabled":
        return "This account is turned off. Contact your hiring team or CTRL Support.";
      default:
        return fallback;
    }
  }
  if (error instanceof Error && !/firebase/i.test(error.message)) {
    return error.message;
  }
  return fallback;
}

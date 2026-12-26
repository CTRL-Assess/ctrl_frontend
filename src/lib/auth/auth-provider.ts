/** Firebase is the sole supported identity provider. */
export function isFirebaseAuthProvider(): boolean {
  return true;
}

export const FIREBASE_AUTH_ROUTE_GONE_MESSAGE =
  "You can't sign in here any more. Use the CTRL sign-in page.";

// Literal `process.env.NAME` read: Expo inlines it at bundle time.
export const clerkPublishableKey =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

/** Accounts are optional: without a key the app runs with no Clerk at all. */
export const clerkEnabled = clerkPublishableKey.length > 0;

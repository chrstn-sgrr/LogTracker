import { getClerkInstance } from "@clerk/expo";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "./sync/database.types";

// Expo inlines EXPO_PUBLIC_* only for literal `process.env.NAME` reads, so
// these cannot go through a lookup helper.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

/**
 * Supabase client, or null unless the Supabase URL and publishable key and the
 * Clerk key are all set, so builds without keys (CI, the web deploy) still run.
 *
 * Supabase trusts Clerk as a third-party provider, so every request carries
 * Clerk's session token and Row Level Security reads the owner from its `sub`.
 * With `accessToken`, supabase-js refuses `supabase.auth`: Clerk owns sign-in.
 * Signed out, the token is null and the request goes out with the publishable
 * key alone, which reaches no rows.
 */
export const supabase =
  url && key && clerkKey
    ? createClient<Database>(url, key, {
        accessToken: async () => {
          // getClerkInstance throws on native, and returns undefined on web,
          // until Clerk has loaded; a request must still go out signed out.
          try {
            return (await getClerkInstance()?.session?.getToken()) ?? null;
          } catch {
            return null;
          }
        },
      })
    : null;

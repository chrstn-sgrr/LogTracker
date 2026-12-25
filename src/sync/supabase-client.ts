import type { SupabaseClient } from "@supabase/supabase-js";
import { SyncError } from "./engine";
import type { SyncClient } from "./engine";
import type { SyncRow, SyncTable } from "./rows";

interface Failure {
  message?: string;
  code?: string;
}

// The tables are typed in database.types.ts, but the sync treats them
// uniformly through row maps, so the query builder is used untyped.
interface LooseTable {
  select: (columns: string) => {
    gt: (column: string, value: string) => LooseQuery;
  } & LooseQuery;
  upsert: (
    rows: SyncRow[],
    options: { onConflict: string },
  ) => PromiseLike<{ error: Failure | null }>;
}
interface LooseQuery {
  order: (column: string, options: { ascending: boolean }) => LooseQuery;
  limit: (count: number) => PromiseLike<{ data: SyncRow[] | null; error: Failure | null }>;
}

const CONFLICT: Record<SyncTable, string> = {
  sessions: "user_id,id",
  routine_folders: "user_id,id",
  routine_days: "user_id,id",
  custom_exercises: "user_id,id",
  exercise_notes: "user_id,exercise_id",
  bodyweight_entries: "user_id,id",
  user_settings: "user_id",
};

/**
 * PostgREST reports a dropped connection as an error with no code. A 22 or 23
 * code is the database refusing the data itself (a check, a type, a range), so
 * retrying the same row can never work; anything else, a sign-in that has not
 * reached Supabase yet included, is worth retrying.
 */
export function toSyncError(error: Failure): SyncError {
  const code = error.code ?? "";
  return new SyncError(
    error.message ?? "Request failed",
    code === "",
    /^2[23]/.test(code),
  );
}

export function supabaseSyncClient(supabase: SupabaseClient<never>): SyncClient {
  const table = (name: SyncTable) =>
    (supabase as unknown as { from: (t: string) => LooseTable }).from(name);
  const guard = async <T>(call: () => PromiseLike<T>): Promise<T> => {
    try {
      return await call();
    } catch (error) {
      throw new SyncError(
        error instanceof Error ? error.message : "Request failed",
        true,
      );
    }
  };
  return {
    async pull(name, after, limit) {
      const base = table(name).select("*");
      const query = after === null ? base : base.gt("server_updated_at", after);
      const { data, error } = await guard(() =>
        query.order("server_updated_at", { ascending: true }).limit(limit),
      );
      if (error) throw toSyncError(error);
      return data ?? [];
    },
    async push(name, rows) {
      const { error } = await guard(() =>
        table(name).upsert(rows, { onConflict: CONFLICT[name] }),
      );
      if (error) throw toSyncError(error);
    },
  };
}

import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useAuth, useClerk, useUser } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { Button, Card, Muted, Title } from "@/components/ui";
import { clerkEnabled } from "@/clerk";
import { syncEngine, useSyncStatus } from "@/sync/runtime";
import type { SyncStatus } from "@/sync/engine";

type Mode = "sign-in" | "sign-up";

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function formatSyncTime(ms: number): string {
  const date = new Date(ms);
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString()
    ? `today at ${time}`
    : `${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

function syncLine(status: SyncStatus): string | null {
  switch (status.phase) {
    case "syncing":
      return "Syncing…";
    case "idle":
      return status.lastSyncedAt === null
        ? "Not synced yet."
        : `Last synced ${formatSyncTime(status.lastSyncedAt)}.`;
    case "needs-choice":
      return null;
    default:
      return status.message;
  }
}

function SyncSection() {
  const status = useSyncStatus();
  if (!syncEngine) return null;
  const engine = syncEngine;
  const line = syncLine(status);
  const failed = status.phase === "offline" || status.phase === "error";

  if (status.phase === "needs-choice") {
    return (
      <View className="mt-3 rounded-xl bg-inset p-3">
        <Text className="text-sm font-semibold text-zinc-50">
          This device last synced with another account.
        </Text>
        <Muted className="mt-1">
          Add the workouts on this device to this account, or replace them with
          this account&apos;s data. Replacing removes them from this device only.
        </Muted>
        <View className="mt-3 flex-row gap-2">
          <Button
            title="Add to this account"
            size="sm"
            onPress={() => void engine.chooseAccountData("add")}
          />
          <Button
            title="Replace"
            variant="secondary"
            size="sm"
            onPress={() => void engine.chooseAccountData("replace")}
          />
        </View>
      </View>
    );
  }

  return (
    <>
      {line ? (
        <Muted className={failed ? "mt-1 text-red-300" : "mt-1"}>{line}</Muted>
      ) : null}
      {status.pending > 0 && status.phase !== "syncing" ? (
        <Muted className="mt-1">
          {plural(status.pending, "change")} not uploaded yet.
        </Muted>
      ) : null}
      <Button
        title={failed ? "Try again" : status.phase === "syncing" ? "Syncing…" : "Sync now"}
        variant="secondary"
        size="sm"
        onPress={() => void engine.syncNow()}
        disabled={status.phase === "syncing"}
        className="mt-3"
      />
    </>
  );
}

function ClerkAccountCard() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const clerk = useClerk();
  const { startHostedAuth } = useHostedAuth();
  const [error, setError] = useState<string | null>(null);
  const [unsent, setUnsent] = useState<number | null>(null);

  const start = async (mode: Mode) => {
    setError(null);
    try {
      // Hosted auth opens a native browser session; on the web build Clerk's
      // own sign-in and sign-up modals do the same job.
      if (Platform.OS === "web") {
        if (mode === "sign-in") clerk.openSignIn({});
        else clerk.openSignUp({});
        return;
      }
      await startHostedAuth({ mode });
    } catch {
      setError("Could not open sign-in. Try again.");
    }
  };

  /** Signing out keeps this device's data; it warns first about changes the account lacks. */
  const askSignOut = () => {
    const pending = syncEngine?.pendingChanges() ?? 0;
    if (pending > 0) setUnsent(pending);
    else void signOut();
  };

  const signOut = async () => {
    setError(null);
    setUnsent(null);
    try {
      // Web signs out to the home page by default; stay on Settings.
      await clerk.signOut(Platform.OS === "web" ? { redirectUrl: "/settings" } : undefined);
    } catch {
      setError("Could not sign out. Try again.");
    }
  };

  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <Card>
      <Title>Account</Title>
      {!isLoaded ? (
        <Muted className="mt-1">Loading…</Muted>
      ) : isSignedIn ? (
        <>
          <Muted className="mt-1">
            {email ? `Signed in as ${email}` : "Signed in"}
          </Muted>
          <SyncSection />
          {unsent !== null ? (
            <View className="mt-3 rounded-xl bg-inset p-3">
              <Text className="text-sm font-semibold text-zinc-50">
                {plural(unsent, "change")} not uploaded yet.
              </Text>
              <Muted className="mt-1">
                Signing out keeps them on this device, but they stay off your
                account until you sign in and sync again.
              </Muted>
              <View className="mt-3 flex-row gap-2">
                <Button title="Stay signed in" size="sm" onPress={() => setUnsent(null)} />
                <Button title="Sign out anyway" variant="secondary" size="sm" onPress={signOut} />
              </View>
            </View>
          ) : (
            <Button
              title="Sign out"
              variant="secondary"
              size="sm"
              onPress={askSignOut}
              className="mt-2"
            />
          )}
        </>
      ) : (
        <>
          <Muted className="mt-1">
            {syncEngine
              ? "Optional. Signing in backs up your workouts and syncs them across your devices. They stay on this device whether or not you sign in."
              : "Optional. Your workouts stay on this device whether or not you sign in."}
          </Muted>
          <View className="mt-3 flex-row gap-2">
            <Button title="Sign in" size="sm" onPress={() => start("sign-in")} />
            <Button
              title="Sign up"
              variant="secondary"
              size="sm"
              onPress={() => start("sign-up")}
            />
          </View>
        </>
      )}
      {error ? <Muted className="mt-2 text-red-300">{error}</Muted> : null}
    </Card>
  );
}

/** Settings section for the optional account; absent when Clerk is not configured. */
export function AccountCard() {
  if (!clerkEnabled) return null;
  return <ClerkAccountCard />;
}

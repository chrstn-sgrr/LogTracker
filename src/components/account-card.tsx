import { useState } from "react";
import { Platform, View } from "react-native";
import { useAuth, useClerk, useUser } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { Button, Card, Muted, Title } from "@/components/ui";
import { clerkEnabled } from "@/clerk";

type Mode = "sign-in" | "sign-up";

function ClerkAccountCard() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const clerk = useClerk();
  const { startHostedAuth } = useHostedAuth();
  const [error, setError] = useState<string | null>(null);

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

  const signOut = async () => {
    setError(null);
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
          <Button
            title="Sign out"
            variant="secondary"
            size="sm"
            onPress={signOut}
            className="mt-3"
          />
        </>
      ) : (
        <>
          <Muted className="mt-1">
            Optional. Your workouts stay on this device whether or not you sign
            in.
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

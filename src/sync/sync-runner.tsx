import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { useAuth } from "@clerk/expo";
import { syncEngine } from "./runtime";

/**
 * Connects Clerk's sign-in and the app's own comings and goings to the sync:
 * sign-in (and every launch while signed in) starts it, coming back to the
 * app or regaining the network runs it again, sign-out stops it.
 */
export function SyncRunner() {
  const { isLoaded, userId } = useAuth();

  useEffect(() => {
    if (!syncEngine || !isLoaded) return;
    if (userId) void syncEngine.signIn(userId);
    else syncEngine.signOut();
  }, [isLoaded, userId]);

  useEffect(() => {
    if (!syncEngine) return;
    const engine = syncEngine;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") engine.foreground();
    });
    const onOnline = () => engine.foreground();
    if (Platform.OS === "web") window.addEventListener("online", onOnline);
    return () => {
      subscription.remove();
      if (Platform.OS === "web") window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}

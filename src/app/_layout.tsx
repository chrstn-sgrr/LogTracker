import "../global.css";
import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { View } from "react-native";
import { vars } from "nativewind";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { BG } from "@/constants";
import { useAppStore } from "@/store";
import { RestWatcher } from "@/rest-watcher";
import { StorageBanner } from "@/components/storage-banner";
import { UpdateBanner } from "@/components/update-banner";
import { useFlushSavesOnBackground } from "@/use-flush-saves";
import { getAccentPreset } from "@/theme";
import { clerkEnabled, clerkPublishableKey } from "@/clerk";
import { SyncRunner } from "@/sync/sync-runner";

/** Wider screens get a phone-width column; on phones it fills the screen. */
const COLUMN_STYLE = {
  flex: 1,
  width: "100%",
  maxWidth: 560,
  alignSelf: "center",
} as const;

/** Wraps the app in Clerk only when a publishable key is set. */
function AuthProvider({ children }: { children: ReactNode }) {
  if (!clerkEnabled) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={clerkPublishableKey} tokenCache={tokenCache}>
      {children}
    </ClerkProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AppLayout />
    </AuthProvider>
  );
}

function AppLayout() {
  // Icons read the font's loaded state during render. Loading it at the root
  // makes the static export inline the @font-face rule and server-render the
  // glyphs, so hydration starts from the same loaded state as the SSR HTML.
  useFonts(Ionicons.font);
  useFlushSavesOnBackground();
  const accentId = useAppStore((s) => s.accentId);
  const accent = getAccentPreset(accentId);
  const roundedCorners = useAppStore((s) => s.roundedCorners);
  const radius = roundedCorners
    ? {
        "--radius-lg": "8px",
        "--radius-xl": "12px",
        "--radius-2xl": "16px",
        "--radius-full": "9999px",
      }
    : {
        "--radius-lg": "0px",
        "--radius-xl": "0px",
        "--radius-2xl": "0px",
        "--radius-full": "0px",
      };

  return (
    <View
      style={[
        { flex: 1 },
        vars({ "--accent-rgb": accent.rgb, ...radius }),
      ]}
      className="bg-inset"
    >
      <StatusBar style="light" />
      <RestWatcher />
      {clerkEnabled ? <SyncRunner /> : null}
      <View style={COLUMN_STYLE}>
      <StorageBanner />
      <UpdateBanner />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: BG },
          headerTintColor: "#fafafa",
          headerTitleStyle: { fontWeight: "600" },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: BG },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="workout/[id]" options={{ title: "Workout" }} />
        <Stack.Screen name="session/[id]" options={{ title: "Session" }} />
        <Stack.Screen name="exercise/[id]" options={{ title: "Exercise" }} />
        <Stack.Screen name="folder/[id]" options={{ title: "Routine" }} />
        <Stack.Screen name="routines" options={{ title: "Routines" }} />
        <Stack.Screen name="template/[id]" options={{ title: "Day" }} />
        <Stack.Screen
          name="exercise-picker"
          options={{ title: "Add exercise", presentation: "modal" }}
        />
        <Stack.Screen
          name="new-exercise"
          options={{ title: "New exercise", presentation: "modal" }}
        />
      </Stack>
      </View>
    </View>
  );
}

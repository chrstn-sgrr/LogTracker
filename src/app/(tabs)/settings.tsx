import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AccountCard } from "@/components/account-card";
import { syncEngine } from "@/sync/runtime";
import { TrendChart } from "@/components/trend-chart";
import { Card, IconButton, Label, Muted, Segmented, Title } from "@/components/ui";
import { backupFileName, parseBackup, serializeBackup } from "@/backup";
import { CSV_FILE, pickBackupText, saveBackupFile } from "@/backup-files";
import { buildHistoryCsv, csvFileName } from "@/export-csv";
import { useExportStatus } from "@/export-status";
import { SetColorKey } from "@/components/set-row";
import { convertWeight, formatWeight } from "@/domain";
import { selectPersistedState } from "@/persistence";
import { useAppStore } from "@/store";
import { ACCENT_PRESETS, getAccentPreset } from "@/theme";
import { MUSCLE_GROUPS } from "@/types";
import type { Unit } from "@/types";
import type { BackupParse } from "@/backup";

const UNITS: Unit[] = ["lb", "kg"];
const CORNERS = ["Sharp", "Rounded"] as const;

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDay(date: string): string {
  const [, month, day] = date.split("-");
  const label = MONTHS[Number(month) - 1];
  return label ? `${label} ${Number(day)}` : date;
}

function formatExportDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

type ImportState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "review"; parsed: Extract<BackupParse, { ok: true }> }
  | { kind: "done"; synced: boolean };

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function DataCard() {
  const replaceData = useAppStore((s) => s.replaceData);
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [importState, setImportState] = useState<ImportState>({ kind: "idle" });
  const lastExportAt = useExportStatus((s) => s.lastExportAt);
  const markExported = useExportStatus((s) => s.markExported);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = async () => {
    setExportError(null);
    try {
      const now = new Date();
      const snapshot = selectPersistedState(useAppStore.getState());
      await saveBackupFile(backupFileName(now), serializeBackup(snapshot, now));
      markExported(now.getTime());
    } catch {
      setExportError("Could not export your data. Try again.");
    }
  };

  const handleExportCsv = async () => {
    setExportError(null);
    try {
      const now = new Date();
      const { sessions, exercises } = useAppStore.getState();
      await saveBackupFile(csvFileName(now), buildHistoryCsv(sessions, exercises), CSV_FILE);
      markExported(now.getTime());
    } catch {
      setExportError("Could not export your history. Try again.");
    }
  };

  const handleImport = async () => {
    try {
      const text = await pickBackupText();
      if (text === null) return;
      const parsed = parseBackup(text);
      setImportState(
        parsed.ok
          ? { kind: "review", parsed }
          : { kind: "error", message: parsed.error },
      );
    } catch {
      setImportState({ kind: "error", message: "Could not read that file." });
    }
  };

  const summary = importState.kind === "review" ? importState.parsed.summary : null;

  return (
    <Card>
      <Title>Your data</Title>
      <Muted className="mt-1">
        Everything is saved on this device only. Export a backup file to keep a
        copy, or import one to restore it.
      </Muted>
      <Muted className="mt-1">
        {lastExportAt === null
          ? "Last export: never"
          : `Last export: ${formatExportDate(lastExportAt)}`}
      </Muted>
      <Pressable
        onPress={handleExport}
        accessibilityRole="button"
        className="mt-3 flex-row items-center justify-between py-2 active:opacity-60"
      >
        <Text className="text-sm font-semibold text-zinc-100">Export data</Text>
        <Ionicons name="share-outline" size={18} color={accentHex} />
      </Pressable>
      <Pressable
        onPress={handleExportCsv}
        accessibilityRole="button"
        className="flex-row items-center justify-between py-2 active:opacity-60"
      >
        <Text className="text-sm font-semibold text-zinc-100">
          Export history (CSV)
        </Text>
        <Ionicons name="grid-outline" size={18} color={accentHex} />
      </Pressable>
      {exportError && <Text className="text-sm text-red-400">{exportError}</Text>}
      <Pressable
        onPress={handleImport}
        accessibilityRole="button"
        className="flex-row items-center justify-between py-2 active:opacity-60"
      >
        <Text className="text-sm font-semibold text-zinc-100">Import data</Text>
        <Ionicons name="download-outline" size={18} color={accentHex} />
      </Pressable>
      {importState.kind === "error" && (
        <Text className="mt-1 text-sm text-red-400">{importState.message}</Text>
      )}
      {importState.kind === "done" && (
        <Text className="mt-1 text-sm text-accent">
          {importState.synced
            ? "Imported. This is now your account's data too, and it syncs next."
            : "Imported. Local data replaced."}
        </Text>
      )}
      {importState.kind === "review" && summary && (
        <View className="mt-2 rounded-xl bg-inset p-3">
          <Text className="text-sm font-semibold text-zinc-50">
            This file holds {plural(summary.workouts, "finished workout")},{" "}
            {plural(summary.routineDays, "routine day")} in{" "}
            {plural(summary.folders, "folder")}, {plural(summary.customExercises, "custom exercise")} and{" "}
            {plural(summary.bodyweightEntries, "weigh-in")}
            {summary.inProgress ? ", plus a workout in progress" : ""}.
          </Text>
          <Muted className="mt-1">
            {syncEngine?.isSignedIn()
              ? "Importing replaces all data on this device and becomes your account's data. Export first if you want to keep it."
              : "Importing replaces all data on this device. Export first if you want to keep it."}
          </Muted>
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => setImportState({ kind: "idle" })}
              accessibilityRole="button"
              className="h-11 flex-1 items-center justify-center rounded-xl border border-line active:bg-zinc-800"
            >
              <Text className="text-sm font-semibold text-zinc-100">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                replaceData(importState.parsed.state);
                // Signed in, the import becomes the account's data too.
                const synced = syncEngine?.isSignedIn() ?? false;
                if (synced) syncEngine?.adoptReplacedData();
                setImportState({ kind: "done", synced });
              }}
              accessibilityRole="button"
              className="h-11 flex-1 items-center justify-center rounded-xl bg-accent active:opacity-80"
            >
              <Text className="text-sm font-bold text-zinc-950">Replace data</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}

export default function SettingsScreen() {
  const unit = useAppStore((s) => s.unit);
  const setUnit = useAppStore((s) => s.setUnit);
  const accentId = useAppStore((s) => s.accentId);
  const setAccent = useAppStore((s) => s.setAccent);
  const accentHex = getAccentPreset(accentId).hex;
  const roundedCorners = useAppStore((s) => s.roundedCorners);
  const setRoundedCorners = useAppStore((s) => s.setRoundedCorners);
  const warmupScheme = useAppStore((s) => s.warmupScheme);
  const setWarmupScheme = useAppStore((s) => s.setWarmupScheme);
  const bodyweightEntries = useAppStore((s) => s.bodyweightEntries);
  const logBodyweight = useAppStore((s) => s.logBodyweight);
  const [draftWeight, setDraftWeight] = useState("");

  const sorted = [...bodyweightEntries].sort((a, b) => a.date.localeCompare(b.date));
  const values = sorted.map((e) => convertWeight(e.weight, e.unit, unit));
  const latest = sorted[sorted.length - 1];
  const delta =
    values.length > 1 ? values[values.length - 1] - values[0] : 0;

  const handleLog = () => {
    const parsed = Number(draftWeight.trim().replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    logBodyweight(parsed, unit);
    setDraftWeight("");
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <AccountCard />

        <Card>
          <Title>Accent color</Title>
          <Muted className="mt-1">Applies across the app instantly.</Muted>
          <View className="mt-3 flex-row flex-wrap gap-3">
            {ACCENT_PRESETS.map((preset) => {
              const selected = preset.id === accentId;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setAccent(preset.id)}
                  accessibilityLabel={preset.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={`h-10 w-10 items-center justify-center rounded-full ${
                    selected ? "border-2 border-zinc-50" : "border border-white/10"
                  }`}
                  style={{ backgroundColor: preset.hex }}
                >
                  {selected && (
                    <Ionicons name="checkmark" size={18} color="#09090b" />
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text className="mt-2 text-sm text-zinc-300">
            {getAccentPreset(accentId).name}
          </Text>
        </Card>

        <Card>
          <Title>Corners</Title>
          <Muted className="mt-1">Applies across the app instantly.</Muted>
          <Segmented
            options={CORNERS}
            value={roundedCorners ? "Rounded" : "Sharp"}
            onChange={(value) => setRoundedCorners(value === "Rounded")}
            className="mt-3"
          />
        </Card>

        <Card>
          <Title>Warmup generator</Title>
          <Muted className="mt-1">
            Used by exercises set to Auto warmups. Each row is one set: percent
            of the heaviest working weight and target reps (e.g. 6-10).
          </Muted>
          {warmupScheme.map((step, i) => (
            <View key={i} className="mt-2 flex-row items-center gap-2">
              <TextInput
                className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
                value={step.percent > 0 ? String(step.percent) : ""}
                onChangeText={(text) => {
                  const n = Number(text.trim().replace(",", "."));
                  const percent = Number.isFinite(n) ? Math.min(n, 100) : 0;
                  setWarmupScheme(
                    warmupScheme.map((s, index) =>
                      index === i ? { ...s, percent } : s,
                    ),
                  );
                }}
                keyboardType="decimal-pad"
                inputMode="decimal"
                placeholder="50"
                placeholderTextColor="#52525b"
              />
              <Text className="text-zinc-500">%</Text>
              <TextInput
                className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
                value={step.reps}
                onChangeText={(text) =>
                  setWarmupScheme(
                    warmupScheme.map((s, index) =>
                      index === i ? { ...s, reps: text } : s,
                    ),
                  )
                }
                placeholder="6-10"
                placeholderTextColor="#52525b"
                autoCapitalize="none"
              />
              <IconButton
                icon="close"
                size="sm"
                dim
                label={`Remove warmup step ${i + 1}`}
                onPress={() =>
                  setWarmupScheme(
                    warmupScheme.filter((_, index) => index !== i),
                  )
                }
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add step"
            onPress={() =>
              setWarmupScheme([...warmupScheme, { percent: 0, reps: "5" }])
            }
            className="mt-2 h-12 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
          >
            <Ionicons name="add" size={16} color={accentHex} />
            <Text className="text-sm font-semibold text-accent">Add step</Text>
          </Pressable>
        </Card>

        <Card>
          <Title>Set box colors</Title>
          <Muted className="mt-1">
            While logging, the weight and reps boxes of each set are colored by how
            the set compares with the same set last time.
          </Muted>
          <View className="mt-3">
            <SetColorKey />
          </View>
        </Card>

        <Card>
          <Title>Units</Title>
          <Muted className="mt-1">
            Applies to volume totals and the routine weight picker. Logged
            sets keep the unit they were entered in.
          </Muted>
          <Segmented
            options={UNITS}
            value={unit}
            onChange={setUnit}
            className="mt-3"
          />
        </Card>

        <Card>
          <Title>Bodyweight</Title>
          <Muted className="mt-1">
            Optional weigh-ins, one per day. Logging again today replaces
            today&apos;s entry.
          </Muted>
          {latest && (
            <View className="mt-2 flex-row items-baseline gap-2">
              <Text className="text-xl font-bold text-zinc-50 tabular-nums">
                {formatWeight(values[values.length - 1], unit)}
              </Text>
              {values.length > 1 && (
                <Text className="text-sm font-semibold text-accent tabular-nums">
                  {delta > 0 ? "+" : ""}
                  {formatWeight(delta, unit)}
                </Text>
              )}
              <Muted>{formatDay(latest.date)}</Muted>
            </View>
          )}
          <View className="mt-3 flex-row items-center gap-2">
            <TextInput
              className="h-12 flex-1 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
              value={draftWeight}
              onChangeText={setDraftWeight}
              onSubmitEditing={handleLog}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={`Body weight (${unit})`}
              placeholderTextColor="#52525b"
            />
            <Pressable
              onPress={handleLog}
              className="h-12 items-center justify-center rounded-xl bg-accent px-5 active:opacity-80"
            >
              <Text className="text-sm font-bold text-zinc-950">Log</Text>
            </Pressable>
          </View>
          {values.length >= 2 ? (
            <View className="mt-3 rounded-xl bg-inset p-3">
              <TrendChart values={values} />
              <View className="mt-1 flex-row justify-between">
                <Muted>{formatDay(sorted[0].date)}</Muted>
                <Muted>{formatDay(latest.date)}</Muted>
              </View>
            </View>
          ) : (
            <Muted className="mt-2">
              {values.length === 1
                ? "Log another weigh-in to see your trend."
                : "No weigh-ins yet. Log one whenever you weigh in."}
            </Muted>
          )}
        </Card>

        <DataCard />

        <Card>
          <Title>Credits</Title>
          <Muted className="mt-1">
            Exercise library metadata via the open-source Workout Guide
            package (@bryllim/workout-guide, MIT).
          </Muted>
          <Muted className="mt-2">
            Exercise pose pictures: Workout Guide by Bryl Lim, licensed CC BY-SA
            4.0. Many are adaptations of Everkinetic artwork, also CC BY-SA 4.0,
            placed on a transparent 512 × 512 canvas and recolored for
            monochrome display. They are shared under the same license.
          </Muted>
          <Pressable
            className="mt-2 flex-row items-center justify-between py-1 active:opacity-60"
            accessibilityRole="link"
            onPress={() =>
              Linking.openURL("https://creativecommons.org/licenses/by-sa/4.0/")
            }
          >
            <Text className="text-sm font-semibold text-zinc-100">
              CC BY-SA 4.0 license
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#52525b" />
          </Pressable>
          <Pressable
            className="flex-row items-center justify-between py-1 active:opacity-60"
            onPress={() => Linking.openURL("https://github.com/everkinetic/data")}
          >
            <Text className="text-sm font-semibold text-zinc-100">
              Everkinetic exercise data (GitHub)
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#52525b" />
          </Pressable>
          <Pressable
            className="flex-row items-center justify-between py-1 active:opacity-60"
            onPress={() => Linking.openURL("https://bryllim.com")}
          >
            <Text className="text-sm font-semibold text-zinc-100">Bryl Lim</Text>
            <Ionicons name="chevron-forward" size={16} color="#52525b" />
          </Pressable>
        </Card>

        <Label className="text-center">
          {MUSCLE_GROUPS.length} muscle groups · LogTracker v0
        </Label>
      </ScrollView>
    </View>
  );
}

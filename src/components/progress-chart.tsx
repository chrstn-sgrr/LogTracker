import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { chartPoints } from "@/domain";
import type { ChartSeriesPoint } from "@/training-stats";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

const PLOT_HEIGHT = 120;
const AXIS_WIDTH = 56;

function shortDate(timestamp: number, withYear: boolean): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/**
 * A line chart with a value axis, first and last dates and a tappable point
 * that names its date and value. Drawn with views, like TrendChart.
 */
export function ProgressChart({
  points,
  format,
}: {
  points: ChartSeriesPoint[];
  format: (value: number) => string;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const selected = Math.min(picked ?? points.length - 1, points.length - 1);
  const values = points.map((p) => p.value);
  const plot = chartPoints(values, width, PLOT_HEIGHT);
  const withYear =
    new Date(points[0].at).getFullYear() !==
    new Date(points[points.length - 1].at).getFullYear();
  const current = points[selected];

  return (
    <View>
      <Text className="text-sm font-semibold text-zinc-100 tabular-nums">
        {shortDate(current.at, true)} · {format(current.value)}
      </Text>
      <View className="mt-2 flex-row">
        <View style={{ width: AXIS_WIDTH, height: PLOT_HEIGHT }} className="justify-between">
          <Text className="text-[11px] text-zinc-500 tabular-nums">
            {format(Math.max(...values))}
          </Text>
          <Text className="text-[11px] text-zinc-500 tabular-nums">
            {format(Math.min(...values))}
          </Text>
        </View>
        <View
          style={{ height: PLOT_HEIGHT }}
          className="flex-1 border-b border-l border-white/[0.08]"
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        >
          {plot.slice(0, -1).map((point, i) => {
            const next = plot[i + 1];
            const length = Math.hypot(next.x - point.x, next.y - point.y);
            const angle = (Math.atan2(next.y - point.y, next.x - point.x) * 180) / Math.PI;
            return (
              <View
                key={`segment-${i}`}
                style={{
                  position: "absolute",
                  left: (point.x + next.x) / 2 - length / 2,
                  top: (point.y + next.y) / 2 - 1,
                  width: length,
                  height: 2,
                  backgroundColor: accentHex,
                  transform: [{ rotate: `${angle}deg` }],
                }}
              />
            );
          })}
          {plot.map((point, i) => (
            <Pressable
              key={`point-${i}`}
              onPress={() => setPicked(i)}
              accessibilityRole="button"
              accessibilityLabel={`${shortDate(points[i].at, true)}, ${format(points[i].value)}`}
              style={{ position: "absolute", left: point.x - 14, top: point.y - 14, width: 28, height: 28 }}
              className="items-center justify-center"
            >
              <View
                className={`rounded-full ${i === selected ? "h-3.5 w-3.5 bg-zinc-50" : "h-2.5 w-2.5 bg-accent"}`}
              />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ marginLeft: AXIS_WIDTH }} className="mt-1 flex-row justify-between">
        <Text className="text-[11px] text-zinc-500">{shortDate(points[0].at, withYear)}</Text>
        <Text className="text-[11px] text-zinc-500">
          {shortDate(points[points.length - 1].at, withYear)}
        </Text>
      </View>
    </View>
  );
}

import { useState } from "react";
import { View } from "react-native";
import { chartPoints } from "@/domain";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

/** A line through evenly spaced values, drawn with views; no charting library. */
export function TrendChart({
  values,
  height = 112,
}: {
  values: number[];
  height?: number;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [width, setWidth] = useState(0);
  const points = chartPoints(values, width, height);

  return (
    <View
      style={{ height }}
      className="w-full"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {points.slice(0, -1).map((point, i) => {
        const next = points[i + 1];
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
      {points.map((point, i) => (
        <View
          key={`point-${i}`}
          className="absolute h-2.5 w-2.5 bg-accent"
          style={{ left: point.x - 5, top: point.y - 5, borderRadius: 9999 }}
        />
      ))}
    </View>
  );
}

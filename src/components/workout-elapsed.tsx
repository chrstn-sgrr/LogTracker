import { useEffect, useState } from "react";
import { Text } from "react-native";
import { formatElapsed } from "@/domain";

/**
 * The workout's running time. It owns the one-second clock, so the tick
 * redraws this label alone and not the exercise cards below it.
 */
export function WorkoutElapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
      {formatElapsed(now - startedAt)}
    </Text>
  );
}

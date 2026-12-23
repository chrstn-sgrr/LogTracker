import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/** The current time, taken again each time the screen comes into focus (tabs stay mounted). */
export function useNowOnFocus(): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
    }, []),
  );
  return now;
}

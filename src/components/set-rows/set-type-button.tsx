import { TypeSheet } from "@/components/exercise-sheets";
import { SET_TYPE_OPTIONS, setTypeStyle } from "@/domain";
import type { SetType } from "@/types";
import { useState } from "react";
import { Pressable, Text } from "react-native";

export function SetTypeButton({
  type,
  number,
  onChange,
}: {
  type: SetType;
  number: number | null;
  onChange: (type: SetType) => void;
}) {
  const [open, setOpen] = useState(false);
  const badge = setTypeStyle(type).badge;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Set type: ${
          SET_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? "Working set"
        }`}
        hitSlop={{ top: 0, left: 4, right: 4 }}
        className={`h-12 w-9 items-center justify-center rounded-lg active:bg-zinc-800 ${setTypeStyle(type).badgeBg}`}
      >
        <Text
          className={`text-sm font-bold tabular-nums ${
            badge ? setTypeStyle(type).text : "text-zinc-600"
          }`}
        >
          {badge ?? number}
        </Text>
      </Pressable>
      {open && (
        <TypeSheet
          value={type}
          onSelect={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

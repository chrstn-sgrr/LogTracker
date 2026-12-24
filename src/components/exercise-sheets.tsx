import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { SetType } from "@/types";
import { SET_TYPE_OPTIONS } from "@/domain";
import { Sheet } from "@/components/ui";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

export { SET_TYPE_OPTIONS };

export function TypeSheet({
  value,
  onSelect,
  onClose,
}: {
  value: SetType;
  onSelect: (type: SetType) => void;
  onClose: () => void;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  return (
    <Sheet title="Set type" onClose={onClose}>
      <ScrollView
        className="mt-3 max-h-96"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-1">
          {SET_TYPE_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => onSelect(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className={`flex-row items-center justify-between rounded-xl px-3 py-2.5 ${
                  selected ? "bg-white/[0.08]" : "active:bg-zinc-800"
                }`}
              >
                <View className="flex-1 pr-2">
                  <Text
                    className={`text-sm ${
                      selected
                        ? "font-bold text-zinc-50"
                        : "font-semibold text-zinc-200"
                    }`}
                  >
                    {option.label}
                  </Text>
                  <Text className="text-xs text-zinc-500">
                    {option.description}
                  </Text>
                </View>
                {selected && (
                  <Ionicons name="checkmark" size={16} color={accentHex} />
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}

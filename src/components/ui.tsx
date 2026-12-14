import { useState } from "react";
import type { ReactNode } from "react";
import { Modal, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { TextInputProps } from "react-native";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <View
      className={`rounded-xl border border-zinc-800 bg-zinc-900 p-4 ${className ?? ""}`}
    >
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled,
  className,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  className?: string;
}) {
  const state = variant === "primary"
    ? "bg-accent active:bg-lime-300"
    : "border border-zinc-700 bg-zinc-900 active:bg-zinc-800";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) =>
        pressed && !disabled ? { transform: [{ scale: 0.98 }] } : undefined
      }
      className={`self-start flex-row items-center justify-center rounded-lg px-5 py-3 ${state} ${
        disabled ? "opacity-40" : ""
      } ${className ?? ""}`}
    >
      <Text
        className={`text-base font-bold ${
          variant === "primary" ? "text-zinc-950" : "text-zinc-100"
        }`}
      >
        {title}
      </Text>
    </Pressable>
  );
}

/**
 * In-app confirmation dialog. RN's Alert.alert is a no-op on web
 * (react-native-web ships an empty implementation), so deletes
 * must not rely on it if they need to work in the browser.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = "Delete",
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center p-4">
        <Pressable className="absolute inset-0 bg-black/70" onPress={onCancel} />
        <View className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <Title>{title}</Title>
          <Muted className="mt-2">{message}</Muted>
          <View className="mt-4 flex-row gap-2">
            <Button
              title="Cancel"
              variant="secondary"
              className="flex-1 self-stretch"
              onPress={onCancel}
            />
            <Pressable
              onPress={onConfirm}
              className="flex-1 flex-row items-center justify-center rounded-lg bg-red-600 px-5 py-3 active:bg-red-500"
            >
              <Text className="text-base font-bold text-white">{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Small square tactile button, e.g. set done/remove. */
export function IconButton({
  icon,
  onPress,
  size = "md",
  active = false,
  dim = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  size?: "md" | "sm";
  active?: boolean;
  dim?: boolean;
}) {
  const box = size === "md" ? "h-11 w-11" : "h-11 w-9";
  const face = active
    ? "border-accent bg-accent active:bg-lime-200"
    : dim
      ? "border-transparent bg-transparent active:bg-zinc-800"
      : "border-zinc-800 bg-zinc-950 active:bg-zinc-800";
  const color = active ? "#09090b" : dim ? "#52525b" : "#71717a";
  return (
    <Pressable
      onPress={onPress}
      className={`${box} items-center justify-center rounded-lg border ${face}`}
    >
      <Ionicons name={icon} size={size === "md" ? 18 : 16} color={color} />
    </Pressable>
  );
}

export function Input({
  className,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { className?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      className={`h-12 rounded-lg border bg-zinc-950 px-3 text-base text-zinc-50 ${
        focused ? "border-accent" : "border-zinc-800"
      } ${className ?? ""}`}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      placeholderTextColor="#52525b"
      {...props}
    />
  );
}

/** Micro caps section label, a signature type detail across the app. */
export function Label({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Text
      className={`text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-500 ${className ?? ""}`}
    >
      {children}
    </Text>
  );
}

export function Title({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Text
      className={`text-xl font-bold tracking-tight text-zinc-50 ${className ?? ""}`}
    >
      {children}
    </Text>
  );
}

export function Muted({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Text className={`text-sm text-zinc-500 ${className ?? ""}`}>
      {children}
    </Text>
  );
}

/** Neutral segmented toggle, e.g. lb / kg. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View
      className={`flex-row rounded-lg border border-zinc-800 bg-zinc-950 p-1 ${className ?? ""}`}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`flex-1 items-center justify-center rounded-md py-2 active:bg-zinc-800 ${
              selected ? "bg-zinc-800" : ""
            }`}
          >
            <Text
              className={`text-sm font-bold uppercase tracking-wide ${
                selected ? "text-zinc-50" : "text-zinc-500"
              }`}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

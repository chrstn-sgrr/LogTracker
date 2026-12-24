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
      className={`rounded-2xl border border-line bg-surface p-4 ${className ?? ""}`}
    >
      {children}
    </View>
  );
}

/** Centered modal panel with a close button, used for pickers and check-ins. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center p-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="absolute inset-0 bg-black/70"
          onPress={onClose}
        />
        <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold tracking-tight text-zinc-50">
              {title}
            </Text>
            <IconButton icon="close" size="sm" label="Close" onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function EmptyState({
  icon,
  message,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  message: string;
}) {
  return (
    <Card className="items-center py-2">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-zinc-800">
        <Ionicons name={icon} size={20} color="#a1a1aa" />
      </View>
      <Muted className="mt-3 text-center">{message}</Muted>
    </Card>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  disabled,
  className,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "destructive" | "ghost";
  size?: "md" | "sm";
  disabled?: boolean;
  className?: string;
  /** Spoken name when the visible title is too short to tell buttons apart. */
  accessibilityLabel?: string;
}) {
  const state =
    variant === "primary"
      ? "bg-accent active:opacity-80"
      : variant === "destructive"
        ? "border border-red-500/30 bg-red-500/10 active:bg-red-500/20"
        : variant === "ghost"
          ? "bg-transparent active:bg-zinc-800"
          : "border border-line bg-surface active:bg-zinc-800";
  const textColor =
    variant === "primary"
      ? "text-zinc-950"
      : variant === "destructive"
        ? "text-red-300"
        : variant === "ghost"
          ? "text-zinc-300"
          : "text-zinc-50";
  const textWeight = variant === "primary" ? "font-bold" : "font-semibold";
  const height = size === "sm" ? "h-10 px-4" : "h-12 px-5";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) =>
        pressed && !disabled ? { transform: [{ scale: 0.98 }] } : undefined
      }
      className={`self-start flex-row items-center justify-center rounded-xl ${height} ${state} ${
        disabled ? "opacity-40" : ""
      } ${className ?? ""}`}
    >
      <Text
        className={`${size === "sm" ? "text-sm" : "text-base"} ${textWeight} ${textColor}`}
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          className="absolute inset-0 bg-black/70"
          onPress={onCancel}
        />
        <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
          <Title>{title}</Title>
          <Muted className="mt-2">{message}</Muted>
          <View className="mt-4 flex-row gap-2">
            <Button
              title="Cancel"
              variant="secondary"
              className="flex-1 self-stretch"
              onPress={onCancel}
            />
            <Button
              title={confirmLabel}
              variant="destructive"
              className="flex-1 self-stretch"
              onPress={onConfirm}
            />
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
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  size?: "md" | "sm";
  active?: boolean;
  dim?: boolean;
  label?: string;
}) {
  const box = size === "md" ? "h-11 w-11" : "h-11 w-10";
  const face = active
    ? "border-accent bg-accent active:opacity-80"
    : dim
      ? "border-transparent bg-transparent active:bg-zinc-800"
      : "border-line bg-inset active:bg-zinc-800";
  const color = active ? "#09090b" : dim ? "#71717a" : "#a1a1aa";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={size === "sm" ? 2 : 0}
      className={`${box} items-center justify-center rounded-full border ${face}`}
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
      className={`h-12 rounded-xl border bg-inset px-3 text-base text-zinc-50 ${
        focused ? "border-accent" : "border-line"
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
      className={`text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-400 ${className ?? ""}`}
    >
      {children}
    </Text>
  );
}

/** Section header for lists: sentence-case semibold, distinct from field labels. */
export function SectionLabel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Text
      className={`text-sm font-semibold text-zinc-100 ${className ?? ""}`}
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
      className={`text-lg font-semibold tracking-tight text-zinc-50 ${className ?? ""}`}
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
    <Text className={`text-sm text-zinc-400 ${className ?? ""}`}>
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
      accessibilityRole="radiogroup"
      className={`flex-row rounded-xl border border-line bg-inset p-1 ${className ?? ""}`}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            accessibilityRole="radio"
            accessibilityLabel={option}
            accessibilityState={{ selected, checked: selected }}
            className={`flex-1 items-center justify-center rounded-lg py-2 active:bg-zinc-800 ${
              selected ? "bg-zinc-700" : ""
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

/**
 * Detail screens show this while saved data hydrates. The static web shell
 * renders the same markup, so the first client render matches it.
 */
export function LoadingState() {
  return (
    <View className="flex-1 items-center justify-center bg-zinc-950">
      <Muted>Loading…</Muted>
    </View>
  );
}

/** Pill toggle for a choice among a few options, e.g. a muscle group. */
export function Chip({
  label,
  selected,
  onPress,
  size = "md",
  multi = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  size?: "md" | "sm";
  /** True when several chips can be on at once; reads as a checkbox, not a radio. */
  multi?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      hitSlop={2}
      className={`min-h-11 items-center justify-center rounded-full active:bg-zinc-800 ${
        size === "sm" ? "px-3" : "px-4"
      } ${selected ? "bg-accent" : "border border-line bg-inset"}`}
    >
      <Text
        className={`font-semibold capitalize ${
          size === "sm" ? "text-xs" : "text-sm"
        } ${selected ? "text-zinc-950" : "text-zinc-300"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Dialog that asks for one name. The draft lives here, so backing out writes
 * nothing; onConfirm receives the trimmed, non-empty name.
 */
export function NameDialog(props: {
  visible: boolean;
  title: string;
  placeholder?: string;
  initialValue?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (name: string) => void;
}) {
  // Mounted only while open, so every opening starts from initialValue.
  return props.visible ? <NameDialogForm {...props} /> : null;
}

function NameDialogForm({
  title,
  placeholder,
  initialValue = "",
  confirmLabel = "Save",
  onCancel,
  onConfirm,
}: {
  title: string;
  placeholder?: string;
  initialValue?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (name: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  const trimmed = value.trim();
  const submit = () => {
    if (trimmed) onConfirm(trimmed);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center p-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          className="absolute inset-0 bg-black/70"
          onPress={onCancel}
        />
        <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
          <Title>{title}</Title>
          <Input
            className="mt-3"
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            autoFocus
            onSubmitEditing={submit}
          />
          <View className="mt-4 flex-row gap-2">
            <Button
              title="Cancel"
              variant="secondary"
              className="flex-1 self-stretch"
              onPress={onCancel}
            />
            <Button
              title={confirmLabel}
              className="flex-1 self-stretch"
              disabled={trimmed.length === 0}
              onPress={submit}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

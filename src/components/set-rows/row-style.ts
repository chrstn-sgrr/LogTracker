import type { SetProgress } from "@/domain";

export function toneFace(tone: SetProgress | null): string {
  return tone === "yellow"
    ? "border-amber-400 bg-amber-400/20"
    : tone === "green"
      ? "border-green-400 bg-green-400/20"
      : tone === "purple"
        ? "border-violet-500 bg-violet-600/40"
        : "border-line bg-inset";
}

export function rowBorder(index: number): string {
  return index > 0 ? "border-t border-zinc-800/60" : "";
}

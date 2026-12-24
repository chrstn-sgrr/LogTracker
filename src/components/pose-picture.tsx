import { Image, View } from "react-native";
import { POSE_IMAGES } from "@/pose-images";

/** Slug of a guide exercise's picture; custom exercises have none. */
export function poseSlug(exerciseId: string): string | null {
  return exerciseId.startsWith("guide:") ? exerciseId.slice("guide:".length) : null;
}

/**
 * The guide's 512 px pose for an exercise on a dark tile; the artwork is
 * white line art on transparent, so it needs the dark surface to read.
 * Renders nothing for exercises without one.
 */
export function PosePicture({
  exerciseId,
  size,
  label,
}: {
  exerciseId: string;
  size: number;
  /** Spoken description; omitted pictures are decorative. */
  label?: string;
}) {
  const slug = poseSlug(exerciseId);
  const source = slug ? POSE_IMAGES[slug] : undefined;
  if (!source) return null;
  return (
    <View
      style={{ width: size, height: size, borderRadius: Math.round(size / 8) }}
      className="items-center justify-center overflow-hidden border border-line bg-inset"
    >
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode="contain"
        accessible={label !== undefined}
        accessibilityLabel={label}
      />
    </View>
  );
}

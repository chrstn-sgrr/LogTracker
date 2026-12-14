/**
 * Pose frames for guide exercises, loaded from the pinned npm CDN build so
 * no image assets are bundled. PNG frames render with plain Image on both
 * native and web; artwork CC BY-SA 4.0 (Everkinetic / Bryl Lim).
 */
export const GUIDE_CDN_BASE =
  "https://cdn.jsdelivr.net/npm/@bryllim/workout-guide@1.0.0";

export function guideFrameUrl(slug: string, frame: 1 | 2 | 3): string {
  return `${GUIDE_CDN_BASE}/assets/${slug}/frame-${frame}.png`;
}

export const GUIDE_ATTRIBUTION =
  "Original exercise artwork by Everkinetic, expanded by Bryl Lim, licensed under CC BY-SA 4.0.";

import type { MotionLevel } from "@/store/useSettings";

/** Maps StudyFlow's motion setting to motion/react's MotionConfig reducedMotion prop. */
export function resolveReducedMotionMode(level: MotionLevel): "always" | "user" {
  return level === "off" ? "always" : "user";
}

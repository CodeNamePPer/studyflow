import { Suspense } from "react";
import { CanvasFallback, UniverseScreen } from "@/components/tree/UniverseScreen";

export default function UniversePage() {
  return (
    <Suspense fallback={<CanvasFallback />}>
      <UniverseScreen />
    </Suspense>
  );
}

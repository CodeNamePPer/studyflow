import { Suspense } from "react";
import { SubjectView } from "@/components/subjects/SubjectView";

export default function SubjectPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <SubjectView />
    </Suspense>
  );
}

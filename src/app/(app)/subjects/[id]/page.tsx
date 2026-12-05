import { Suspense } from "react";
import { SubjectView } from "@/components/subjects/SubjectView";
import { ListPageSkeleton } from "@/components/ui/PageSkeleton";

export default function SubjectPage() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <SubjectView />
    </Suspense>
  );
}

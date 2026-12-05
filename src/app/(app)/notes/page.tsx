import { Suspense } from "react";
import { NotesView } from "@/components/notes/NotesView";
import { CardGridSkeleton } from "@/components/ui/PageSkeleton";

export default function NotesPage() {
  return (
    <Suspense fallback={<CardGridSkeleton />}>
      <NotesView />
    </Suspense>
  );
}

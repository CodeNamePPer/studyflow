import { Suspense } from "react";
import { NotesView } from "@/components/notes/NotesView";

export default function NotesPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <NotesView />
    </Suspense>
  );
}

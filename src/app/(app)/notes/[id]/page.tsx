import { Suspense } from "react";
import { NoteView } from "@/components/notes/NoteView";
import { NoteEditorSkeleton } from "@/components/ui/PageSkeleton";

export default function NotePage() {
  return (
    <Suspense fallback={<NoteEditorSkeleton />}>
      <NoteView />
    </Suspense>
  );
}

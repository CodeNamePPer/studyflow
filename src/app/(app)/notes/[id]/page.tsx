import { Suspense } from "react";
import { NoteView } from "@/components/notes/NoteView";

export default function NotePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <NoteView />
    </Suspense>
  );
}

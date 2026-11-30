import { Suspense } from "react";
import { SearchView } from "@/components/search/SearchView";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <SearchView />
    </Suspense>
  );
}

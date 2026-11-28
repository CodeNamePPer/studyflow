import { Suspense } from "react";
import { AccountView } from "@/components/auth/AccountView";

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <AccountView />
    </Suspense>
  );
}

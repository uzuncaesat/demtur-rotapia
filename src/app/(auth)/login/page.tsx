import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050506]" />}>
      <AuthCard />
    </Suspense>
  );
}

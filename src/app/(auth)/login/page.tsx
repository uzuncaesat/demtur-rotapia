import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { isRegistrationOpen } from "@/lib/registration";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050506]" />}>
      <AuthCard registrationOpen={isRegistrationOpen()} />
    </Suspense>
  );
}

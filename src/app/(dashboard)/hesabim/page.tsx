"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/account/change-password-form";

export default function HesabimPage() {
  return (
    <div>
      <PageHeader title="Hesabım" description="Giriş şifrenizi değiştirin." />
      <ChangePasswordForm />
    </div>
  );
}

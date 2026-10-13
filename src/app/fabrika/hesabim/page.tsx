"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/account/change-password-form";

export default function FabrikaHesabimPage() {
  return (
    <div>
      <PageHeader title="Hesabım" description="Portal giriş şifrenizi değiştirin." />
      <ChangePasswordForm />
    </div>
  );
}

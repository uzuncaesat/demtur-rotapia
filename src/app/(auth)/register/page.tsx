import { redirect } from "next/navigation";

// Kayıt formu giriş kartının içinde (animasyonlu "Hesap Oluştur" görünümü)
export default function RegisterPage() {
  redirect("/login?mode=signup");
}

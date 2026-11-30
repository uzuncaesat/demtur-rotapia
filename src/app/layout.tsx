import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import { EnvBadge } from "@/components/env-badge";
import { BRAND_NAME } from "@/components/brand/logo";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: `${BRAND_NAME} — personel servis taşımacılığı yönetim sistemi`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" suppressHydrationWarning className={`${jakarta.variable} dark`}>
      <body className="font-sans antialiased">
        <Providers>
          {children}
          <Toaster />
          <EnvBadge />
        </Providers>
      </body>
    </html>
  );
}

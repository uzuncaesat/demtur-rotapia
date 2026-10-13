import { FactoryShell } from "@/components/layout/factory-shell";

export default function FactoryLayout({ children }: { children: React.ReactNode }) {
  return <FactoryShell>{children}</FactoryShell>;
}

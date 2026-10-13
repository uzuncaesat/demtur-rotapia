// Hakediş kesintileri için sunucu yardımcıları (doğrulama + kapatılmış ay kuralı)
import { prisma } from "@/lib/prisma";
import type { Session } from "next-auth";

export class DeductionError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/**
 * Tedarikçinin ve (verildiyse) aracın bu organizasyona ait olduğunu, aracın o tedarikçiye
 * bağlı olduğunu doğrular. Ay kapatılmışsa (tedarikçinin o ayki puantajlarından biri kilitliyse)
 * yalnızca ADMIN kesinti ekleyip değiştirebilir.
 */
export async function assertDeductionAllowed(
  session: Session,
  organizationId: string,
  input: { supplierId: string; vehicleId: string | null; yil: number; ay: number }
) {
  const supplier = await prisma.supplier.findFirst({
    where: { id: input.supplierId, organizationId },
    select: { id: true, firmaAdi: true },
  });
  if (!supplier) throw new DeductionError("Tedarikçi bulunamadı", 404);

  if (input.vehicleId) {
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: input.vehicleId, organizationId },
      select: { supplierId: true },
    });
    if (!vehicle) throw new DeductionError("Araç bulunamadı", 404);
    if (vehicle.supplierId !== supplier.id) {
      throw new DeductionError("Seçilen araç bu tedarikçiye ait değil", 400);
    }
  }

  if (session.user.role !== "ADMIN") {
    const locked = await prisma.timesheet.count({
      where: { yil: input.yil, ay: input.ay, lockedAt: { not: null }, vehicle: { supplierId: supplier.id } },
    });
    if (locked > 0) {
      throw new DeductionError("Bu ay kapatılmış; kesintiyi yalnızca yönetici değiştirebilir.", 409);
    }
  }

  return supplier;
}

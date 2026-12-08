import { prisma } from "@/lib/prisma";

// Kaydın verilen organizasyona ait olup olmadığını kontrol eden yardımcılar.
// Bulunamazsa veya başka organizasyona aitse null döner; endpoint 404 vermeli.

export function findOrgProject(id: string, organizationId: string) {
  return prisma.project.findFirst({
    where: { id, organizationId },
    select: { id: true, aktif: true },
  });
}

export function findOrgVehicle(id: string, organizationId: string) {
  return prisma.vehicle.findFirst({
    where: { id, organizationId },
    select: { id: true },
  });
}

export function findOrgRoute(id: string, organizationId: string) {
  return prisma.route.findFirst({
    where: { id, project: { organizationId } },
  });
}

export function findOrgTimesheet(id: string, organizationId: string) {
  return prisma.timesheet.findFirst({
    where: { id, project: { organizationId } },
    select: {
      id: true,
      projectId: true,
      lockedAt: true,
      yil: true,
      ay: true,
      project: { select: { ad: true } },
      vehicle: { select: { plaka: true } },
    },
  });
}

export function findOrgProjectVehicle(id: string, organizationId: string) {
  return prisma.projectVehicle.findFirst({
    where: { id, project: { organizationId } },
    select: { id: true, projectId: true },
  });
}

export function findOrgSupplier(id: string, organizationId: string) {
  return prisma.supplier.findFirst({
    where: { id, organizationId },
    select: { id: true },
  });
}

// Ek iş gibi proje + araç + tedarikçi referansı taşıyan kayıtlar için
export async function belongsToOrg(
  refs: { projectId: string; vehicleId: string; supplierId: string },
  organizationId: string
): Promise<boolean> {
  const [project, vehicle, supplier] = await Promise.all([
    findOrgProject(refs.projectId, organizationId),
    findOrgVehicle(refs.vehicleId, organizationId),
    findOrgSupplier(refs.supplierId, organizationId),
  ]);
  return Boolean(project && vehicle && supplier);
}

export function findOrgUser(id: string, organizationId: string) {
  return prisma.user.findFirst({
    where: { id, organizationId },
    select: { id: true, role: true, email: true },
  });
}

export function findOrgTour(id: string, organizationId: string) {
  return prisma.tour.findFirst({
    where: { id, organizationId },
    select: { id: true, ad: true, durum: true, baslangic: true, bitis: true, kisiBasiFiyat: true, kontenjan: true },
  });
}

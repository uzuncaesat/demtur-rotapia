-- Fabrika portalı: proje erişimi + aylık onay/itiraz. Mevcut veri etkilenmez.
-- CreateTable
CREATE TABLE "FactoryAccess" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "FactoryAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FactoryApproval" (
    "id" TEXT NOT NULL,
    "yil" INTEGER NOT NULL,
    "ay" INTEGER NOT NULL,
    "durum" TEXT NOT NULL,
    "not" TEXT,
    "userName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "FactoryApproval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FactoryAccess_userId_projectId_key" ON "FactoryAccess"("userId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "FactoryApproval_projectId_yil_ay_key" ON "FactoryApproval"("projectId", "yil", "ay");

-- AddForeignKey
ALTER TABLE "FactoryAccess" ADD CONSTRAINT "FactoryAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactoryAccess" ADD CONSTRAINT "FactoryAccess_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactoryApproval" ADD CONSTRAINT "FactoryApproval_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactoryApproval" ADD CONSTRAINT "FactoryApproval_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "TicketRelationType" AS ENUM ('RELATED', 'DUPLICATE_OF');

-- CreateTable
CREATE TABLE "TicketRelation" (
    "id" UUID NOT NULL,
    "sourceTicketId" UUID NOT NULL,
    "targetTicketId" UUID NOT NULL,
    "type" "TicketRelationType" NOT NULL DEFAULT 'RELATED',
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketRelation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TicketRelation_sourceTicketId_idx" ON "TicketRelation"("sourceTicketId");

-- CreateIndex
CREATE INDEX "TicketRelation_targetTicketId_idx" ON "TicketRelation"("targetTicketId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketRelation_sourceTicketId_targetTicketId_type_key" ON "TicketRelation"("sourceTicketId", "targetTicketId", "type");

-- AddForeignKey
ALTER TABLE "TicketRelation" ADD CONSTRAINT "TicketRelation_sourceTicketId_fkey" FOREIGN KEY ("sourceTicketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketRelation" ADD CONSTRAINT "TicketRelation_targetTicketId_fkey" FOREIGN KEY ("targetTicketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketRelation" ADD CONSTRAINT "TicketRelation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

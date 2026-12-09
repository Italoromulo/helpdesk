-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "resolutionCycle" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "TicketRating" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "resolutionCycle" INTEGER NOT NULL DEFAULT 1,
    "requesterId" UUID NOT NULL,
    "technicianId" UUID,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TicketRating_technicianId_idx" ON "TicketRating"("technicianId");

-- CreateIndex
CREATE INDEX "TicketRating_score_idx" ON "TicketRating"("score");

-- CreateIndex
CREATE INDEX "TicketRating_createdAt_idx" ON "TicketRating"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TicketRating_ticketId_resolutionCycle_key" ON "TicketRating"("ticketId", "resolutionCycle");

-- AddForeignKey
ALTER TABLE "TicketRating" ADD CONSTRAINT "TicketRating_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketRating" ADD CONSTRAINT "TicketRating_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketRating" ADD CONSTRAINT "TicketRating_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "AutomationTrigger" AS ENUM ('TICKET_CREATED', 'SLA_AT_RISK', 'SLA_BREACHED');

-- CreateEnum
CREATE TYPE "AutomationActionType" AS ENUM ('ASSIGN_TECHNICIAN', 'SET_PRIORITY', 'NOTIFY_ADMINS', 'ESCALATE_PRIORITY');

-- CreateTable
CREATE TABLE "AutomationRule" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "trigger" "AutomationTrigger" NOT NULL,
    "conditionCategoryId" UUID,
    "conditionPriority" "Priority",
    "conditionKeyword" TEXT,
    "actionType" "AutomationActionType" NOT NULL,
    "actionTechnicianId" UUID,
    "actionPriority" "Priority",
    "priorityOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecutionLog" (
    "id" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "trigger" "AutomationTrigger" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EXECUTED',
    "details" TEXT,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomationExecutionLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AutomationRule_active_trigger_idx" ON "AutomationRule"("active", "trigger");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_ticketId_idx" ON "AutomationExecutionLog"("ticketId");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_executedAt_idx" ON "AutomationExecutionLog"("executedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecutionLog_ruleId_ticketId_trigger_key" ON "AutomationExecutionLog"("ruleId", "ticketId", "trigger");

-- AddForeignKey
ALTER TABLE "AutomationRule" ADD CONSTRAINT "AutomationRule_conditionCategoryId_fkey" FOREIGN KEY ("conditionCategoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationRule" ADD CONSTRAINT "AutomationRule_actionTechnicianId_fkey" FOREIGN KEY ("actionTechnicianId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionLog" ADD CONSTRAINT "AutomationExecutionLog_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AutomationRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionLog" ADD CONSTRAINT "AutomationExecutionLog_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

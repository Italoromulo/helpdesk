-- CreateEnum
CREATE TYPE "WebhookFormat" AS ENUM ('JSON', 'SLACK', 'DISCORD', 'TEAMS');

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "defaultTasks" JSONB;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "anonymizedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WebhookEndpoint" ADD COLUMN     "format" "WebhookFormat" NOT NULL DEFAULT 'JSON';

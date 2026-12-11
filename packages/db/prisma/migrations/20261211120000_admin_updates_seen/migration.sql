-- Change 002 (TR-018): the newest admin "Updates" month each admin has opened.
ALTER TABLE "AdminUser" ADD COLUMN "updatesSeenMonth" TEXT;

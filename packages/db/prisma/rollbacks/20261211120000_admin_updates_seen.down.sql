-- Change 002 (TR-018): undo 20261211120000_admin_updates_seen. Drops only the new column.
ALTER TABLE "AdminUser" DROP COLUMN "updatesSeenMonth";

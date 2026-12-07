-- Reverses 20261207120000_store_delivery_link. Drops only what it added.
-- Run by hand (psql) and then delete the migration row:
--   DELETE FROM "_prisma_migrations" WHERE migration_name = '20261207120000_store_delivery_link';
ALTER TABLE "StoreConfig" DROP COLUMN "deliveryEnabled", DROP COLUMN "deliveryUrl";

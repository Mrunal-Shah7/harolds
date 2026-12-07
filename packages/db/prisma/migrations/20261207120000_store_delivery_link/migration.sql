-- Store-configurable "Order delivery" button on the storefront home page.
-- Every existing branch keeps the link that was hard-coded until now, shown, so nothing changes
-- on the storefront until an admin edits it in Store settings.
ALTER TABLE "StoreConfig" ADD COLUMN "deliveryEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreConfig" ADD COLUMN "deliveryUrl" TEXT;
UPDATE "StoreConfig"
SET "deliveryUrl" = 'https://www.doordash.com/store/51035085?utm_source=mx_share&aw=ToYEXtfMfeYuP_Lz'
WHERE "deliveryUrl" IS NULL;

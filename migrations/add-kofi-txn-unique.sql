-- Migration: add unique index on Donations.kofi_transaction_id to prevent duplicate webhook deliveries
-- Safe to run repeatedly (IF NOT EXISTS). Partial index excludes NULLs explicitly.
-- Run deduplication check first:
--   SELECT kofi_transaction_id, COUNT(*) FROM Donations
--   WHERE kofi_transaction_id IS NOT NULL
--   GROUP BY kofi_transaction_id HAVING COUNT(*) > 1;
-- If any rows are returned, remove duplicates before running this migration.
CREATE UNIQUE INDEX IF NOT EXISTS idx_donations_kofi_txn
    ON Donations(kofi_transaction_id)
    WHERE kofi_transaction_id IS NOT NULL;

-- Coupon commission type locking — run once against production D1 database
ALTER TABLE Coupons ADD COLUMN locked_style TEXT;
ALTER TABLE Coupons ADD COLUMN locked_size TEXT;

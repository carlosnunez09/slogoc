-- Coupon background locking — run once against production D1 database
ALTER TABLE Coupons ADD COLUMN locked_background TEXT;

-- Email tracking migration — run once against production D1 database
-- Tracks which status emails have been sent per commission so re-advancing
-- after a reopen never triggers duplicate emails.
ALTER TABLE Commissions ADD COLUMN emails_sent TEXT;

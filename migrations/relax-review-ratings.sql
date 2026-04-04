-- Migration: make sub-ratings and review_text optional in Reviews table
-- SQLite does not support ALTER COLUMN, so we recreate the table.

PRAGMA defer_foreign_keys = TRUE;

CREATE TABLE Reviews_new (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  commission_id        INTEGER NOT NULL,
  nickname             TEXT NOT NULL,
  overall_rating       INTEGER NOT NULL CHECK(overall_rating BETWEEN 1 AND 5),
  communication_rating INTEGER CHECK(communication_rating BETWEEN 1 AND 5),
  turnaround_rating    INTEGER CHECK(turnaround_rating BETWEEN 1 AND 5),
  cost_rating          INTEGER CHECK(cost_rating BETWEEN 1 AND 5),
  review_text          TEXT,
  private_feedback     TEXT,
  status               TEXT NOT NULL DEFAULT 'pending',
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (commission_id) REFERENCES Commissions(id) ON DELETE CASCADE
);

INSERT INTO Reviews_new SELECT * FROM Reviews;

DROP TABLE Reviews;

ALTER TABLE Reviews_new RENAME TO Reviews;

CREATE INDEX IF NOT EXISTS idx_reviews_status ON Reviews(status);

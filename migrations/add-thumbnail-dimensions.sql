-- Add thumbnail pixel dimensions so browsers can reserve the right space before loading,
-- eliminating layout shift (CLS) caused by images resizing their containers.
ALTER TABLE Artworks ADD COLUMN thumbnail_width INTEGER;
ALTER TABLE Artworks ADD COLUMN thumbnail_height INTEGER;

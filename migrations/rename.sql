UPDATE Artworks
SET
    filename = REPLACE(filename, ' ', '_')
WHERE
    filename LIKE '% %';
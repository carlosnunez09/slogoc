-- Add 'finished' and 'fullcolor' tags to all artworks NOT already tagged 'sketches'
-- This updates all homepage-eligible artwork

-- Since tags are stored as JSON arrays (e.g. '["2025"]'), we need to handle merging.
-- Strategy: update rows where tags does NOT contain 'sketches'
-- and add the new tags if they aren't already present.

-- For rows with existing tags like ["2025"]  → ["2025","finished","fullcolor"]
-- For rows with null/empty tags              → ["finished","fullcolor"]

UPDATE Artworks
SET
    tags = (
        CASE
        -- Already has both tags, skip
            WHEN tags LIKE '%"finished"%'
            AND tags LIKE '%"fullcolor"%' THEN tags
            -- Has finished but not fullcolor
            WHEN tags LIKE '%"finished"%'
            AND tags NOT LIKE '%"fullcolor"%' THEN REPLACE(tags, ']', ',"fullcolor"]')
            -- Has fullcolor but not finished
            WHEN tags NOT LIKE '%"finished"%'
            AND tags LIKE '%"fullcolor"%' THEN REPLACE(tags, ']', ',"finished"]')
            -- Has neither, but has other tags (non-empty array)
            WHEN tags IS NOT NULL
            AND tags != ''
            AND tags != '[]' THEN REPLACE(
                tags,
                ']',
                ',"finished","fullcolor"]'
            )
            -- Null or empty → brand new array
            ELSE '["finished","fullcolor"]'
        END
    )
WHERE (
        tags IS NULL
        OR tags NOT LIKE '%"sketches"%'
    );
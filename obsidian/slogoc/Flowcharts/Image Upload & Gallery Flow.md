# Image Upload & Gallery Flow

> How artwork gets from the admin's computer into the gallery.

## Upload Pipeline

```mermaid
flowchart TD
    A([Admin in AdminDashboard.vue]) --> B[Select image file\nfill in caption / tags]
    B --> C[applyWatermark\nin browser via HTML5 Canvas]
    C --> D{Watermark\nenabled for\nthis commission?}
    D -->|Yes| E[Draw watermark overlay\non canvas]
    D -->|No| F[Use original canvas]
    E --> G[canvas.toBlob\noutput as WebP]
    F --> G
    G --> H[Build FormData:\nimage, caption,\ndisplay_caption, tags JSON]
    H --> I[POST /api/upload\nx-admin-passcode header]

    subgraph SERVER["Server — upload.js"]
        I --> J[checkRateLimit\nauth.js]
        J --> K{Blocked?}
        K -->|Yes| L[429]
        K -->|No| M{Passcode valid?}
        M -->|No| N[401]
        M -->|Yes| O[clearFailedAttempts]
        O --> P[Parse FormData\nget image + metadata]
        P --> Q{File > 20MB?}
        Q -->|Yes| R[413 File too large]
        Q -->|No| S[Parse tags JSON array\nfind year tag e.g. 2025]
        S --> T[Build R2 key:\nyear/timestamp-filename]
        T --> U[MEDIA_BUCKET.put\nupload to R2]
        U --> V[INSERT INTO Artworks\nfilename, caption,\ndisplay_caption, tags]
        V --> W[201 return new Artwork row]
    end

    W --> X[AdminDashboard shows\nnew image in staging queue]
```

---

## Image Serving Pipeline

```mermaid
flowchart TD
    A([Browser requests\n/api/image/2025/filename.webp]) --> B[image/path.js handler]
    B --> C[Extract path from URL]
    C --> D[MEDIA_BUCKET.get\npath from R2]
    D --> E{Object found?}
    E -->|No| F{Try fallback:\npath without extension\n+ .webp}
    F -->|Still not found| G[404 Not Found]
    F -->|Found| H
    E -->|Yes| H[Stream R2 object\nwith headers:]
    H --> I["Cache-Control:\npublic, max-age=31536000,\nimmutable\n1-year cache"]
    I --> J[200 image response\nto browser]
```

---

## R2 Storage Layout

```mermaid
flowchart LR
    subgraph R2["R2 Bucket: slogoc-media"]
        direction TB
        Y24["2024/\n  *.png / *.webp"]
        Y25["2025/\n  timestamp-filename.webp"]
        Y26["2026/\n  timestamp-filename.webp"]
        BK["backup/\n  Original PNGs\n  pre-WebP migration"]
    end

    subgraph DB["D1 — Artworks table"]
        A1["filename = '2025/1234567890-art.webp'"]
        A2["tags = '[\"2025\",\"furry\",\"bust\"]'"]
    end

    DB -->|filename used as R2 key| R2
```

---

## Gallery Display Flow

```mermaid
sequenceDiagram
    actor Visitor
    participant Gallery as GalleryTab.vue
    participant API as /api/art
    participant DB as D1 Artworks
    participant R2 as R2 slogoc-media

    Visitor->>Gallery: Open Gallery tab
    Gallery->>API: GET /api/art
    API->>DB: SELECT * FROM Artworks ORDER BY created_at DESC
    DB-->>API: rows with filename, display_caption, tags
    API-->>Gallery: JSON array of artworks
    Gallery->>Gallery: Render image grid
    Visitor->>Gallery: Click artwork
    Gallery->>Gallery: Open ArtModal.vue
    Gallery->>R2: GET /api/image/{filename}
    R2-->>Gallery: Image bytes (1yr cache)
    Gallery-->>Visitor: Full-screen image view
```

---

## Artwork Metadata

| Field | Admin Label | Public Label | Notes |
|---|---|---|---|
| `caption` | Title (admin only) | Never shown | Internal reference |
| `display_caption` | Caption (shown to visitors) | Shown if set | Optional public text |
| `tags` | Tags | Used for filtering | JSON string array e.g. `["2025","furry","bust","fullcolor"]` |
| `filename` | — | — | R2 key: `year/timestamp-name.webp` |

## WebP Migration Status

From `docs/PERFORMANCE_PLAN.md` — estimated **~60-70% bandwidth savings** by converting all PNGs to WebP.

- Script: `scripts/migrate-to-webp.mjs`
- Backs up originals to `backup/` prefix in R2
- Updates `Artworks.filename` in D1 to `.webp` paths
- New uploads already output WebP via `canvas.toBlob('image/webp', 0.9)`

## Related Notes

- [[Architecture]] — R2 binding and storage overview
- [[Database Schema]] — Artworks table definition
- [[Commission Lifecycle Flow]] — Watermark per commission

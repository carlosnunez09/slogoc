# Data Flow & API Map

> Complete map of all API endpoints, what they read/write, and who can call them.

## Full API Map

```mermaid
flowchart LR
    subgraph PUBLIC["🌍 Public (No Auth)"]
        P1["GET /api/art\nList all artworks"]
        P2["GET /api/queue\nPublic commission queue"]
        P3["GET /api/reviews\nApproved reviews only"]
        P4["POST /api/commissions\nSubmit commission"]
        P5["POST /api/contact\nContact form"]
        P6["POST /api/reviews/submit?token=\nSubmit review via token"]
        P7["GET /api/image/path\nServe R2 image"]
        P8["GET /sitemap.xml\nSEO sitemap"]
    end

    subgraph ADMIN_EP["🔒 Admin (x-admin-passcode required)"]
        A1["PATCH /api/art?id=\nEdit caption / tags"]
        A2["DELETE /api/art?id=\nDelete artwork"]
        A3["GET /api/commissions\nAll commissions (admin view)"]
        A4["PATCH /api/commissions?id=\nAdvance pipeline / add notes"]
        A5["GET /api/reviews?all=true\nAll reviews incl. pending"]
        A6["PATCH /api/reviews?id=\nApprove or delete review"]
        A7["POST /api/upload\nUpload artwork to R2 + D1"]
        A8["POST /api/auth\nVerify passcode"]
    end

    subgraph DB_ACCESS["Storage Access"]
        D1[(D1 Database)]
        R2[(R2 slogoc-media)]
        KV[(KV RATE_LIMITS)]
    end

    P1 --> D1
    P2 --> D1
    P3 --> D1
    P4 --> D1
    P4 --> KV
    P5 --> KV
    P6 --> D1
    P6 --> KV
    P7 --> R2

    A1 --> D1
    A2 --> D1
    A2 --> R2
    A3 --> D1
    A4 --> D1
    A5 --> D1
    A6 --> D1
    A7 --> D1
    A7 --> R2
    A8 --> KV
```

### More endpoints (same storage model)

The diagram above is simplified. Also in the repo:

| Endpoint | Auth | Storage |
|----------|------|---------|
| `GET` / `POST` / `PATCH` / `DELETE` `/api/blog` | mixed | D1 |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/donations` | mixed | D1 |
| `POST` `/api/kofi-webhook` | Ko-fi signature | D1 |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/coupons` | admin | D1 |
| `POST` `/api/coupons/validate` | public | D1 + KV |
| `POST` `/api/commissions/send-artwork` | admin | R2 + Resend |
| `POST` `/api/admin/thumbnails` | admin | R2 + D1 |
| `POST` `/api/discord-ping` | admin | KV + Discord |

See [[Architecture]] for the full route table.

---

## Request / Response Detail

### Public Endpoints

```mermaid
flowchart TD
    subgraph GET_ART["GET /api/art"]
        GA1[SELECT * FROM Artworks\nORDER BY created_at DESC] --> GA2[Add R2 image URL\nto each row]
        GA2 --> GA3[Return JSON array]
    end

    subgraph GET_QUEUE["GET /api/queue"]
        GQ1["SELECT safe fields only\nnot email, ip, admin_notes\nWHERE deleted_at IS NULL\nAND status NOT IN finished stages\nORDER BY created_at ASC"] --> GQ2[Return JSON array]
    end

    subgraph GET_REVIEWS["GET /api/reviews"]
        GR1["SELECT * FROM Reviews\nWHERE status = 'approved'\nORDER BY created_at DESC\nLIMIT 10"] --> GR2[Return JSON array]
    end

    subgraph POST_COMMISSION["POST /api/commissions"]
        PC1[Validate fields\nhoneypot + KV rate limit] --> PC2[INSERT INTO Commissions\nstatus = pending]
        PC2 --> PC3[Send receipt + owner\nnotification emails]
        PC3 --> PC3b[Optional Discord embed\nif DISCORD_WEBHOOK_URL set]
        PC3b --> PC4[Return JSON success + id]
    end
```

### Admin Endpoints

```mermaid
flowchart TD
    subgraph PATCH_COMM["PATCH /api/commissions?id="]
        direction TB
        PM1[checkAdminPasscode] --> PM2{status\nchanging to\nfinished?}
        PM2 -->|Yes| PM3[Generate review_token UUID\nSet finished_at]
        PM2 -->|No| PM4
        PM3 --> PM4[UPDATE Commissions row]
        PM4 --> PM5{Is new status\na notify stage?}
        PM5 -->|Yes| PM6[📧 Send status email to client]
        PM5 -->|No - waiting stage| PM7[Skip email]
        PM6 --> PM8[Return 200]
        PM7 --> PM8
    end

    subgraph PATCH_REVIEW["PATCH /api/reviews?id="]
        PR1[checkAdminPasscode] --> PR2{action?}
        PR2 -->|status: approved| PR3[UPDATE Reviews\nSET status = approved]
        PR2 -->|deleted: true| PR4[DELETE FROM Reviews WHERE id]
        PR3 --> PR5[Return 200]
        PR4 --> PR5
    end
```

---

## Entity Relationship Diagram

```mermaid
erDiagram
    Artworks {
        int id PK
        text filename
        text caption
        text display_caption
        text tags
        timestamp created_at
    }

    Commissions {
        int id PK
        text name
        text name_platform
        text email
        text commission_type
        text description
        text reference_urls
        text budget
        text status
        text admin_notes
        text gallery_agreed
        text ip_address
        text deleted_at
        text review_token
        text finished_at
        timestamp created_at
        timestamp updated_at
    }

    Reviews {
        int id PK
        int commission_id FK
        text nickname
        int overall_rating
        int communication_rating
        int turnaround_rating
        int cost_rating
        text review_text
        text private_feedback
        text status
        timestamp created_at
    }

    BlogPosts {
        int id PK
        text title
        text content
        int pinned
        timestamp created_at
    }

    Commissions ||--o| Reviews : "has one review"
```

---

## Commission Status Values

```mermaid
flowchart LR
    subgraph ACTIVE["Active Statuses"]
        S1[pending]
        S2[accepted]
        S3[sketching]
        S4[w_sketch]
        S5[lining]
        S6[w_lining]
        S7[coloring]
        S8[w_coloring]
        S9[rendering]
        S10[w_rendering]
    end

    subgraph TERMINAL["Terminal Statuses"]
        T1[finished]
        T2[completed]
        T3[declined]
    end

    style T1 fill:#2a3a2a,stroke:#5a8a5a
    style T2 fill:#2a3a2a,stroke:#5a8a5a
    style T3 fill:#3a2a2a,stroke:#8a5a5a
    style S4 fill:#3a3a2a,stroke:#8a8a5a
    style S6 fill:#3a3a2a,stroke:#8a8a5a
    style S8 fill:#3a3a2a,stroke:#8a8a5a
    style S10 fill:#3a3a2a,stroke:#8a8a5a
```

> Yellow = waiting stages (internal holds, no client email)
> Green = terminal finished states
> Red = declined

## Related Notes

- [[Commission Lifecycle Flow]] — Step-by-step commission journey
- [[Admin Auth Flow]] — How passcode checking works
- [[Database Schema]] — Full column definitions

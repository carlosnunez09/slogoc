# Review Token Flow

> How one-time review links are generated, validated, and consumed.

## Token Lifecycle

```mermaid
flowchart TD
    A([Commission marked\nstatus = finished]) --> B[Generate UUID v4\nreview_token]
    B --> C[UPDATE Commissions\nSET review_token = uuid\nSET finished_at = now]
    C --> D[📧 Email client\nwith link:\nhttps://slogoc.com/review?token=uuid]

    D --> E([Client receives email])
    E --> F[Client visits\n/review?token=uuid]
    F --> G[ReviewPage.vue mounts]
    G --> H[Extract token from\nURL search params]
    H --> I[POST /api/reviews/submit?token=uuid]

    subgraph VALIDATE["Server Validation"]
        I --> J{Rate limit:\n3/IP/hour\nKV: review_ratelimit:IP}
        J -->|Blocked| K[429 Rate Limited]
        J -->|OK| L{SELECT id FROM Commissions\nWHERE review_token = ?}
        L -->|Not found / NULL| M[404 invalid_token]
        L -->|Found| N[Validate form fields]
        N --> O{All fields valid?}
        O -->|No| P[400 validation error]
        O -->|Yes| Q[INSERT INTO Reviews\nstatus = pending]
        Q --> R[UPDATE Commissions\nSET review_token = NULL\n☝ one-time use enforced]
        R --> S[Increment KV counter\nTTL 3600s]
        S --> T{Private feedback\nprovided?}
        T -->|Yes| U[📧 Private feedback\nemail → owner]
        T -->|No| V
        U --> V[201 success]
    end

    V --> W[ReviewPage.vue shows\n✅ Thank you message]

    M --> X[ReviewPage.vue shows\n❌ Link already used or invalid]
```

---

## Review submission form fields

```mermaid
flowchart LR
    subgraph FORM["ReviewPage.vue"]
        F1["nickname\nRequired"]
        F2["overall_rating\nRequired · 1–5"]
        F3["communication_rating\nOptional · 1–5"]
        F4["turnaround_rating\nOptional · 1–5"]
        F5["cost_rating\nOptional · 1–5"]
        F6["review_text\nOptional · public"]
        F7["private_feedback\nOptional · admin-only email"]
    end
```

Server validation mirrors `functions/api/reviews/submit.js` (see migration `relax-review-ratings` in [[Database Schema]]).

---

## Where Reviews Appear

```mermaid
flowchart TD
    R([Review submitted]) --> P[status = pending]
    P --> A[Admin sees in dashboard\nReviews tab]
    A --> B{Admin action?}
    B -->|Approve| C[status = approved]
    B -->|Delete| D[Row deleted permanently]
    C --> E[GET /api/reviews returns it\nLIMIT 10 newest approved]
    E --> F[⭐ Displayed on public site\nQueueTab / Home sections\nas implemented]
    F --> G[Shows: nickname, star ratings,\nreview text, ✓ Verified Buyer]
```

---

## Token Security Properties

| Property | Implementation |
|---|---|
| Uniqueness | UUID v4 — statistically impossible to collide |
| Fast lookup | Unique partial index on `review_token WHERE NOT NULL` → O(log n) |
| One-time use | Token set to `NULL` immediately after successful submission |
| Brute force protection | 3 attempts/IP/hour via KV rate limiting |
| Stale token UX | If NULL or missing → friendly message, not error screen |
| Token scope | One token per commission, tied to that commission's `id` |

## Related Notes

- [[Commission Lifecycle Flow]] — Full commission journey
- [[Admin Auth Flow]] — Rate limiting architecture
- [[Database Schema]] — Reviews and Commissions tables

# Admin Auth Flow

> How admin authentication and rate limiting works across all protected endpoints.

## Auth Decision Flow

```mermaid
flowchart TD
    A([Admin request\nany protected endpoint]) --> B[Read x-admin-passcode\nheader]

    B --> C[checkRateLimit\nauth.js]
    C --> D{KV key\nratelimit:IP\nexists?}

    D -->|No key| E[attempts = 0]
    D -->|Key found| F[Parse attempts count]

    E --> G{attempts >= 5?}
    F --> G

    G -->|Yes — BLOCKED| H[429 Too Many Failed Attempts\nTry again in 15 minutes]

    G -->|No — OK| I{passcode header\n=== ADMIN_PASSCODE\nenv var?}

    I -->|No match| J[recordFailedAttempt\nIncrement KV counter\nTTL = 900s / 15 min]
    J --> K[401 Unauthorized\nInvalid Admin Passcode]

    I -->|Match| L[clearFailedAttempts\nDelete KV key]
    L --> M[✅ Authorized\nproceed to handler]
```

---

## KV Rate Limit Keys

```mermaid
flowchart LR
    subgraph KV_KEYS["KV Namespace: RATE_LIMITS"]
        K1["ratelimit:{IP}\n5 attempts / 15 min\nAdmin endpoints"]
        K2["contact_ratelimit:{IP}\n5 submissions / 1 hour\nContact form"]
        K3["review_ratelimit:{IP}\n3 submissions / 1 hour\nReview submit"]
    end

    subgraph ENDPOINTS["Protected Endpoints"]
        E1["/api/auth\n/api/art\n/api/commissions PATCH\n/api/upload\n/api/reviews PATCH"]
        E2["/api/contact POST"]
        E3["/api/reviews/submit POST"]
    end

    E1 --> K1
    E2 --> K2
    E3 --> K3
```

---

## Sequence: Admin PATCH Commission

```mermaid
sequenceDiagram
    actor Admin
    participant Dashboard as AdminDashboard.vue
    participant API as /api/commissions
    participant Auth as auth.js
    participant KV as RATE_LIMITS KV
    participant DB as D1 Database
    participant Email as Resend API

    Admin->>Dashboard: Click "Advance to Sketching"
    Dashboard->>API: PATCH /api/commissions?id=5\nx-admin-passcode: secret
    API->>Auth: checkAdminPasscode(request, env)
    Auth->>KV: GET ratelimit:{IP}
    KV-->>Auth: null (no prior failures)
    Auth->>Auth: verify passcode === ADMIN_PASSCODE
    Auth->>KV: DELETE ratelimit:{IP} (clear on success)
    Auth-->>API: { authorized: true }
    API->>DB: UPDATE Commissions SET status='sketching' WHERE id=5
    DB-->>API: OK
    API->>Email: POST /emails (status update to client)
    Email-->>API: 200 OK
    API-->>Dashboard: 200 { success: true }
    Dashboard-->>Admin: UI updates to new stage
```

---

## Auth Module Exports

`functions/api/auth.js` exports three functions used across endpoints:

| Function | Used By | Purpose |
|---|---|---|
| `checkAdminPasscode(req, env)` | commissions, art, reviews, upload | Full rate-limit + verify combo |
| `checkRateLimit(req, env)` | upload.js | Check only (manual verify after) |
| `recordFailedAttempt(env, key, count)` | upload.js | Increment KV counter |
| `clearFailedAttempts(env, key)` | upload.js | Delete KV key on success |

> `upload.js` uses the lower-level functions directly rather than `checkAdminPasscode`, but the logic is identical.

## Related Notes

- [[Project Overview]] — System map
- [[Commission Lifecycle Flow]] — How commissions are managed
- [[Development Commands]] — How to test admin locally

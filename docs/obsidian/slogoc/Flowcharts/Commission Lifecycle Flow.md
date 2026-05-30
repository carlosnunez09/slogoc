# Commission Lifecycle Flow

> End-to-end journey from a client submitting a commission request to leaving a review.

## Full Lifecycle

```mermaid
flowchart TD
    A([Client visits /]) --> B[CommissionsTab.vue\nfills out form]
    B --> C{Honeypot\nfield empty?}
    C -->|No — bot| REJECT1[❌ Silently rejected]
    C -->|Yes — human| D[POST /api/commissions]

    D --> E{Rate limit\ncheck KV}
    E -->|Blocked| REJECT2[429 Too Many Requests]
    E -->|OK| F[Insert into D1\nCommissions table\nstatus = pending]

    F --> G[Send emails via Resend]
    G --> G1[📧 Receipt → client\ncommission #ID + summary]
    G --> G2[📧 Notification → owner\nwith pending count + all details]
    G --> G3{DISCORD_WEBHOOK_URL\nconfigured?}
    G3 -->|Yes| G4[Discord embed\nnew commission]
    G3 -->|No| H
    G4 --> H[Commission is now PENDING]

    subgraph ADMIN["Admin Dashboard — Pipeline Management"]
        H --> I[Admin reviews\nin AdminDashboard.vue]
        I --> J{Accept or Decline?}
        J -->|Decline| K[PATCH status = declined]
        K --> K1[📧 Decline email → client]
        J -->|Accept| L[PATCH status = accepted]
        L --> L1[📧 Accepted email → client]
        L1 --> M[Advance through pipeline stages\nsee Pipeline Stages diagram]
        M --> N[PATCH status = finished]
    end

    N --> O[Generate UUID review_token\nSave to Commissions row\nSet finished_at timestamp]
    O --> P[📧 Completion email → client\ncontains review link]
    P --> Q[Client visits\n/review?token=uuid]

    Q --> R{Token valid\nin D1?}
    R -->|Invalid / used| S[❌ Friendly error message\ntoken already used]
    R -->|Valid| T[ReviewPage.vue\nshows review form]

    T --> U[Client submits review\nPOST /api/reviews/submit?token=]
    U --> V{Rate limit\n3/IP/hour}
    V -->|Blocked| W[429 Too Many Requests]
    V -->|OK| X[Insert Review row\nstatus = pending]
    X --> Y[NULL the review_token\none-time use enforced]
    Y --> Z{Private feedback\nincluded?}
    Z -->|Yes| Z1[📧 Private feedback email → owner]
    Z -->|No| AA
    Z1 --> AA[✅ 201 success response]

    AA --> BB[Admin approves review\nPATCH /api/reviews?id=]
    BB --> CC[Review status = approved]
    CC --> DD[⭐ Review appears on public site]
```

---

## Pipeline Stages Detail

```mermaid
stateDiagram-v2
    direction LR

    [*] --> pending : Commission submitted

    pending --> accepted : Admin accepts
    pending --> declined : Admin declines
    declined --> [*]

    state "Active Work" as WORK {
        accepted --> sketching : Begin sketch
        sketching --> w_sketch : Sketch done\nawaiting client
        w_sketch --> lining : Client approves\n[Lineart only]
        w_sketch --> coloring : Client approves\n[Flat / Full Render]
        lining --> w_lining : Lining done\nawaiting client
        w_lining --> finished : Client approves
        coloring --> w_coloring : Colors done\nawaiting client
        w_coloring --> rendering : Client approves\n[Full Render only]
        w_coloring --> finished : Client approves\n[Flat Color]
        rendering --> w_rendering : Render done\nawaiting client
        w_rendering --> finished : Client approves
    }

    finished --> [*] : Review token generated\nEmail sent

    note right of w_sketch : ⏸ Waiting stages\nNo client email\nInternal hold only
    note right of w_lining : ⏸ Waiting stages\nNo client email\nInternal hold only
```

---

## Pipeline by Art Style

```mermaid
flowchart LR
    subgraph LA["🖊 Lineart"]
        direction LR
        L1[pending] --> L2[accepted] --> L3[sketching] --> L4[w_sketch] --> L5[lining] --> L6[w_lining] --> L7[finished]
    end

    subgraph FC["🎨 Flat Color"]
        direction LR
        F1[pending] --> F2[accepted] --> F3[sketching] --> F4[w_sketch] --> F5[coloring] --> F6[w_coloring] --> F7[finished]
    end

    subgraph FR["✨ Full Render"]
        direction LR
        R1[pending] --> R2[accepted] --> R3[sketching] --> R4[w_sketch] --> R5[coloring] --> R6[w_coloring] --> R7[rendering] --> R8[w_rendering] --> R9[finished]
    end
```

---

## Email Triggers

```mermaid
flowchart TD
    subgraph TRIGGERS["Status → Email Sent"]
        S1[Commission submitted] -->|always| E1[📧 Receipt to client\n+ Owner notification]
        S2[accepted] -->|always| E2[📧 Status update to client]
        S3[sketching / lining\ncoloring / rendering] -->|always| E3[📧 Stage update to client]
        S4[finished] -->|always| E4[📧 Completion + review link to client]
        S5[declined] -->|always| E5[📧 Decline notice to client]
        S6[Review submitted\nwith private feedback] -->|if feedback present| E6[📧 Private feedback to owner]
    end

    style E1 fill:#2a3a2a,stroke:#5a8a5a
    style E2 fill:#2a3a2a,stroke:#5a8a5a
    style E3 fill:#2a3a2a,stroke:#5a8a5a
    style E4 fill:#2a3a2a,stroke:#5a8a5a
    style E5 fill:#3a2a2a,stroke:#8a5a5a
    style E6 fill:#2a2a3a,stroke:#5a5a8a
```

---

## Commission form fields (high level)

| Area | Examples | Persisted in D1? |
|------|----------|------------------|
| Identity | `name`, `name_platform`, `email` | Yes (`Commissions` columns) |
| Slot | `commission_style`, `commission_size`, `commission_background` | Style yes; size/bg folded into `commission_type` / quote (see [[Database Schema]]) |
| Brief | `description` | Yes |
| References | multipart `ref_image_*` | Yes (`reference_urls` JSON after R2 upload) |
| Coupon | `coupon_code` | Yes (`coupon_code`, `discount_applied`, redemption row) |
| Consent | `gallery_agreed` | Yes |
| Bot trap | honeypot `website` | Must be empty to accept |

## Related notes

- [[Review Token Flow]] — Detailed review submission diagram
- [[Admin Auth Flow]] — How admin passcode works
- [[Database Schema]] — Commissions and Reviews tables

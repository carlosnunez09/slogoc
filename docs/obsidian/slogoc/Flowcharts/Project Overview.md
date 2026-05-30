# Project Overview — System Map

> Full architecture map of all systems in Slogoc. Each node links to a more detailed note.

```mermaid
flowchart TD
    subgraph CLIENT["🌐 Client Browser"]
        A[Visitor] -->|views| B[slogoc.com]
        B --> C{Which Page?}
        C -->|/| D[MainLayout — Tabbed SPA]
        C -->|/admin| E[AdminDashboard]
        C -->|/review?token=| F[ReviewPage]
        C -->|/tos| G[TosPage]

        D --> D1[Home Tab]
        D --> D2[Gallery Tab]
        D --> D3[Commissions Tab]
        D --> D4[Queue Tab]
        D --> D5[Contact Tab]
        D --> D6[Donors Tab]
    end

    subgraph CF["☁️ Cloudflare Infrastructure"]
        subgraph PAGES["Cloudflare Pages"]
            MW[_middleware.js\nDomain redirect]
            FUNC[Pages Functions\n/api/* routes]
            STATIC[Static Assets\n dist/]
        end

        subgraph STORAGE["Storage Bindings"]
            D1DB[(D1 SQLite\nslogoc-db)]
            R2[(R2 Bucket\nslogoc-media)]
            KV[(KV Namespace\nRATE_LIMITS)]
        end
    end

    subgraph EMAIL["📧 Email — Resend API"]
        RESEND[resend.com\nAPI]
        CUST_MAIL[Customer Inbox]
        OWNER_MAIL[slogoc@slogoc.com]
    end

    subgraph DISCORD["💬 Discord (optional)"]
        DW[Incoming Webhook\nDISCORD_WEBHOOK_URL]
    end

    B --> MW
    MW -->|slogoc.pages.dev| REDIRECT[301 → slogoc.com]
    MW --> STATIC
    MW --> FUNC

    FUNC --> D1DB
    FUNC --> R2
    FUNC --> KV

    FUNC -->|status updates\nreceipts\nreview links| RESEND
    RESEND --> CUST_MAIL
    RESEND --> OWNER_MAIL

    FUNC -.->|new commission embed\n+ admin ping| DW
```

## Key Entry Points

| URL | Handler | Description |
|---|---|---|
| `/` | `MainLayout.vue` | Tabbed portfolio SPA |
| `/admin` | `AdminDashboard.vue` | Full management panel |
| `/review?token=` | `ReviewPage.vue` | One-time review form |
| `/api/*` | `functions/api/` | All backend endpoints |
| `/api/image/[[path]]` | `image/[[path]].js` | Serve R2 images |
| `/sitemap.xml` | `sitemap.xml.js` | SEO sitemap |

## Related Notes

- [[Commission Lifecycle Flow]] — End-to-end commission journey
- [[Admin Auth Flow]] — Authentication and rate limiting
- [[Review Token Flow]] — Review submission system
- [[Database Schema]] — Full table reference
- [[Architecture]] — Stack and bindings reference

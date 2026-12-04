# Architecture diagrams

日本語版: [../07_アーキテクチャ図.md](../07_アーキテクチャ図.md)

These diagrams show how "HomeStock" (おうちストック) and "HomeStock Disaster" (おうちストック 防災) run from one codebase and two config files.
The diagrams are written in [Mermaid](https://mermaid.js.org/) and render directly on GitHub. PNG versions are in `docs/images/` and are linked under each diagram.
The labels inside the diagrams are already in English so they can be used in the submission.

| # | Diagram | Content |
|---|---|---|
| 1 | [Overall layout (public server)](#1-overall-layout-public-server) | Containers on Lightsail and the flow of traffic |
| 2 | [Config-driven design (one codebase, two apps)](#2-config-driven-design-one-codebase-two-apps) | The core of Skeleton Crew. The only difference is the config file |
| 3 | [Backend request flow](#3-backend-request-flow) | The layers a single request passes through |
| 4 | [Libraries in use](#4-libraries-in-use) | Backend, frontend and verification |
| 5 | [Database](#5-database) | How the tables relate (accounts are shared, households are per app) |
| 6 | [Moving between apps](#6-moving-between-apps) | How to switch apps without logging in again |
| 7 | [Development environment](#7-development-environment) | The local (Podman) layout |
| 8 | [How Kiro was used](#8-how-kiro-was-used) | Contents of `.kiro/` and the development flow |

## 1. Overall layout (public server)

One AWS Lightsail instance (Sydney, Ubuntu 24.04, 2 vCPU, 2 GB memory) runs four containers.
Only ports 80, 443 and 22 are open to the outside. The database and the backends cannot be reached from outside the server.

![Overall layout](../images/01-deployment.png)

```mermaid
flowchart TB
  user(["Browser / Phone"])
  subgraph aws["AWS Lightsail  -  Ubuntu 24.04, 2 vCPU, 2 GB, static IP"]
    fw["Firewall: 80, 443, 22 only"]
    subgraph docker["Docker Compose project: homestock-prod"]
      web["web<br/>Caddy 2<br/>HTTPS (Let's Encrypt) + static files<br/>+ reverse proxy"]
      bh["backend-home<br/>Node.js 22 + Express<br/>APP_CONFIG = homestock"]
      bd["backend-disaster<br/>Node.js 22 + Express<br/>APP_CONFIG = homestock-disaster"]
      db[("db<br/>PostgreSQL 16<br/>one database for both apps")]
    end
    vol1[("volume: pgdata")]
    vol2[("volume: caddy_data<br/>certificates")]
  end

  user -- "HTTPS  home.IP.sslip.io" --> fw
  user -- "HTTPS  bousai.IP.sslip.io" --> fw
  fw --> web
  web -- "/api, /socket.io<br/>(home host)" --> bh
  web -- "/api, /socket.io<br/>(bousai host)" --> bd
  bh --> db
  bd --> db
  db --- vol1
  web --- vol2
```

- **The same image is started twice** (`backend-home` and `backend-disaster`). The only difference is the environment variable `APP_CONFIG`.
- **Traffic is routed by host name.** `home.…` is HomeStock and `bousai.…` is HomeStock Disaster. Both serve the same built frontend files (the React build output).
- **There is one database.** Accounts are shared; households, stock and shopping memos are separate for each app (diagram 5).
- There is no domain name, so the setup uses **sslip.io**, which turns an IP address directly into a domain name.

## 2. Config-driven design (one codebase, two apps)

This is the core of Skeleton Crew. The code has no app-specific branches. **The differences are read from config files (JSON).**

![Config-driven design](../images/02-config-driven.png)

```mermaid
flowchart LR
  subgraph apps["apps/  (one folder per app)"]
    c1["homestock/<br/>config.json, seed.json, compose.yml"]
    c2["homestock-disaster/<br/>config.json, seed.json, compose.yml"]
  end

  subgraph code["Shared code  (no app-specific branches)"]
    be["backend/<br/>Express API"]
    fe["frontend/<br/>React SPA"]
  end

  c1 -- "APP_CONFIG" --> be
  c2 -- "APP_CONFIG" --> be
  be -- "GET /api/config<br/>name, icon, features, categories,<br/>Kiro lines, thresholds" --> fe

  fe --> r1["Home app<br/>Expenses, Deal links,<br/>Purchase approval"]
  fe --> r2["Disaster app<br/>Sufficiency, Checklist,<br/>Offline (PWA), Purchase approval"]
```

| Config item | HomeStock | HomeStock Disaster |
|---|---|---|
| `features` | Expenses, deal links, purchase approval | Stock sufficiency, checklist, offline, purchase approval |
| `categories` | Food, clothes, furniture, office supplies | Water, food, medicine, hygiene supplies |
| `kiro` lines | Friendly household advisor | Reliable disaster-preparedness partner |
| Approval threshold | 30,000 yen | 10,000 yen |

- In an app where a feature flag (`features`) is off, the API returns 404 and the screen route is not registered (`middleware/feature.ts`, `App.tsx`).
- Config consistency is checked by a hook (`scripts/hooks/check-app-config.mjs`), which verifies that the keys of the two apps match.

## 3. Backend request flow

The layers a single request passes through. They run from top to bottom.

![Backend request flow](../images/03-backend-pipeline.png)

```mermaid
flowchart TB
  req(["HTTP request"]) --> m1["helmet (security headers)<br/>cors (own origin only)"]
  m1 --> m2["express.json<br/>1 MB  (OCR route: 10 MB)"]
  m2 --> m3["Rate limiting (per IP)<br/>API 300/min, login failures 10/15 min,<br/>register 10/hour, OCR 10/min"]
  m3 --> m4["authMiddleware<br/>JWT (HS256) verify"]
  m4 --> m5["householdMiddleware<br/>find the user's household<br/>for THIS app (app_id)"]
  m5 --> m6["idempotency<br/>Idempotency-Key replay (POST)"]
  m6 --> m7["requireFeature<br/>404 when the app's feature flag is off"]
  m7 --> h["Route handler<br/>validate (lib/validate.ts)<br/>parameterized SQL ($1, $2 ...)"]
  h --> pg[("PostgreSQL via pg pool")]
  h --> io["Socket.io<br/>emit to the household room"]
  h --> res(["JSON  { success, data }  or  { success: false, error: { code, message } }"])
  h -. "throw fail(code, message)" .-> eh["errorHandler"]
  eh --> res
```

| Layer | Location | Role |
|---|---|---|
| Input validation | `lib/validate.ts` | Type, length, range and date checks. Invalid input gives 400, not 500 |
| Household scoping | `lib/app-household.ts` | `findHouseholdId(db, userId, appId)`. Households of the other app never get mixed in |
| Errors | `lib/errors.ts` | Handlers only throw `fail(code, message)`. `asyncHandler` catches it |
| At startup | `db/migrate.ts` | Applies unapplied SQL in `db/migrations/` without deleting data |

## 4. Libraries in use

![Libraries in use](../images/04-libraries.png)

```mermaid
flowchart LR
  subgraph fe["Frontend"]
    direction TB
    f1["React 19 + TypeScript 5.7"]
    f2["Vite 6 (build / dev server)"]
    f3["Tailwind CSS 4<br/>3 themes via CSS variables"]
    f4["React Router 7"]
    f5["axios (API client)"]
    f6["socket.io-client (realtime)"]
    f7["html5-qrcode (scan)<br/>qrcode.react (invite QR)"]
    f8["Service Worker + Cache Storage<br/>(offline, PWA)"]
  end

  subgraph be["Backend"]
    direction TB
    b1["Node.js 22 + Express 4.22 + TypeScript"]
    b2["pg 8 (PostgreSQL driver)"]
    b3["jsonwebtoken (JWT) + bcryptjs"]
    b4["helmet + cors + express-rate-limit"]
    b5["socket.io 4.8 (auth by JWT)"]
    b6["tesseract.js 5 (OCR, jpn + eng)"]
  end

  subgraph infra["Infrastructure"]
    direction TB
    i1["PostgreSQL 16"]
    i2["Caddy 2 (HTTPS, proxy)"]
    i3["Docker / Podman Compose"]
    i4["AWS Lightsail"]
  end

  subgraph qa["Verification (in containers)"]
    direction TB
    q1["node:test + tsx (unit tests)"]
    q2["Playwright 1.49 (Chromium)"]
    q3["axe-core 4.10 (accessibility)"]
    q4["Kiro hooks (security gate, config check)"]
  end

  fe -- "REST + WebSocket" --> be
```

- `npm audit` reports **0** known vulnerabilities in the dependencies (for both the backend and the frontend).
- The verification tools (Playwright, axe-core) are not included in the production image. They run in a separate container (`scripts/browser/Containerfile`).

## 5. Database

**Accounts (`users`) are shared by the two apps.** Everything from the household (`households.app_id`) down is **separate for each app**.

![Database](../images/05-database.png)

```mermaid
erDiagram
  users ||--o{ household_members : "joins"
  households ||--o{ household_members : "has"
  households ||--o{ categories : "has"
  households ||--o{ items : "has"
  categories ||--o{ items : "classifies"
  items ||--o{ notifications : "triggers"
  items ||--o{ purchase_history : "snapshot of"
  households ||--o{ purchase_history : "has"
  households ||--o{ shopping_items : "has"
  households ||--o{ deal_sites : "has"
  households ||--o{ purchase_requests : "has"
  users ||--o{ purchase_requests : "requests / reviews"
  households ||--o{ evacuation_checklist : "has"
  households ||--|| household_disaster_settings : "has"
  categories ||--o{ sufficiency_standards : "per-person amount"
  households ||--o{ ocr_corrections : "learned fixes"
  users ||--o{ login_handoffs : "one-time app switch code"
  users ||--o| kiro_settings : "costume"
  households ||--o{ idempotency_keys : "replay cache"

  users {
    uuid id PK
    string email UK
    string password "bcrypt hash"
    string name
  }
  households {
    uuid id PK
    string name
    string app_id "homestock or homestock-disaster"
    string invite_code UK
  }
  household_members {
    uuid household_id FK
    uuid user_id FK
    string role "owner or member"
  }
  items {
    uuid id PK
    uuid household_id FK
    uuid category_id FK
    string name
    int quantity
    date expiry_date
    int price "unit price"
  }
  purchase_history {
    uuid household_id FK
    string item_name "snapshot"
    int price "unit price x quantity"
    date purchased_at
  }
  purchase_requests {
    uuid household_id FK
    uuid requested_by FK
    int amount
    string status "pending, approved, rejected"
  }
  login_handoffs {
    string code_hash PK "SHA-256, 60 s, single use"
    uuid user_id FK
    string target_app_id
  }
```

| Table | Used by | Note |
|---|---|---|
| `purchase_history` | HomeStock | The record of a purchase at the time it was registered (it remains even if the item is deleted) |
| `deal_sites` | HomeStock | The list of deal-site links |
| `household_disaster_settings`, `sufficiency_standards`, `evacuation_checklist` | HomeStock Disaster | Number of people and days, the per-person per-day amounts, the evacuation bag |
| `purchase_requests` | Both | Purchase approval (`features.purchaseApproval`) |
| `schema_migrations` | Both | The record of applied migrations |

## 6. Moving between apps

The "Switch" button moves you to the other app **without logging in again**. Only a one-time code goes into the URL, never the token itself.

![Moving between apps](../images/06-app-switch.png)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant H as Home app (frontend)
  participant HB as Home backend
  participant D as Disaster app (frontend)
  participant DB as Disaster backend

  U->>H: Tap "Switch"
  H->>HB: POST /api/auth/handoff { target: disaster }
  HB-->>H: one-time code (256-bit, stored as hash, 60 s)
  H->>D: Redirect to the disaster app, code in the URL fragment
  Note over D: The fragment (after the hash sign) is never sent<br/>to a server, so the code is not in any access log
  D->>DB: POST /api/auth/handoff/redeem { code }
  DB->>DB: DELETE ... WHERE hash, target_app_id, not expired  (one statement)
  DB-->>D: JWT for the same account
  D-->>U: Logged in (confirmation if a different user)
```

## 7. Development environment

Locally (Windows + Podman), both apps can run at the same time. The backend runs with `tsx watch`, and the frontend uses Vite hot reload.

![Development environment](../images/07-dev-environment.png)

```mermaid
flowchart LR
  dev(["Browser<br/>WSL IP : port"])
  subgraph podman["Podman (WSL)"]
    f1["frontend<br/>Vite :5173"]
    f2["frontend-disaster<br/>Vite :5174"]
    b1["backend<br/>:3001<br/>APP_CONFIG = homestock"]
    b2["backend-disaster<br/>:3002<br/>APP_CONFIG = homestock-disaster"]
    d[("db<br/>PostgreSQL 16")]
  end
  dev --> f1
  dev --> f2
  f1 -- "proxy /api" --> b1
  f2 -- "proxy /api" --> b2
  b1 --> d
  b2 --> d
```

- Do not run `compose down -v` or `volume rm` against the development database (a hook blocks it).
- To check behavior in the production layout (diagram 1), use `docker-compose.prod.yml`.

## 8. How Kiro was used

![How Kiro was used](../images/08-kiro-workflow.png)

```mermaid
flowchart LR
  subgraph kiro[".kiro/"]
    sp["specs/<br/>requirements, design, tasks<br/>(one folder per feature)"]
    hk["hooks/<br/>security gate, verify on stop,<br/>volume-delete guard, config check"]
    st["steering/<br/>project rules (config-driven,<br/>account vs household, migrations)"]
  end

  idea(["Idea / design doc"]) --> sp
  sp --> impl["Kiro implements<br/>task by task"]
  st -. "context" .-> impl
  impl --> hk
  hk -- "block (exit 2) on<br/>secrets, SQL concat,<br/>npm audit high,<br/>type errors, down -v" --> impl
  impl --> ver["Verification scripts<br/>API checks, Playwright,<br/>axe-core, unit tests"]
  ver --> done(["Commit + push"])
```

- For each feature, a spec (requirements, design, tasks) was written first, and then the feature was implemented (`.kiro/specs/`).
- Before `git commit` / `git push`, a hook checks for secrets, dangerous SQL and `npm audit` findings, and stops the command if it finds a problem.

# 🏠 HomeStock Template (おうちストック)

日本語版: [README.md](README.md)

> **Kiroween 2026**: Skeleton Crew category

This project abstracts "inventory management" into one template and derives two apps with different purposes from it.

> The apps have an **English / Japanese interface**. A switch is on the login, register and settings screens. Screens, Kiro's lines, notifications and error messages follow the chosen language. The `config.json` files stay in Japanese; their English texts are in `messages.en.json` next to them.

## Submission and operations

- [Try HomeStock](https://home.54-79-28-109.sslip.io/login) or [HomeStock Disaster](https://bousai.54-79-28-109.sslip.io/login).
- [Devpost text and judge instructions](docs/en/DEVPOST.md) · [Final demo video](docs/en/video/HomeStock-Kiroween.mp4) · [English captions](docs/en/video/HomeStock-Kiroween.en.srt)
- [Architecture](docs/en/architecture.md) · [Kiro specs, hooks and steering](.kiro/) · [Lightsail deployment and updates](docs/en/deployment-lightsail.md)

## The two apps

Each app lives in its own folder under `apps/`.

| | [HomeStock (おうちストック)](apps/homestock/) | [HomeStock Disaster (おうちストック 防災)](apps/homestock-disaster/) |
|---|---|---|
| Icon | 🏠 | 🛡️ |
| Purpose | Everyday savings and convenience | Safety in an emergency |
| Categories | Food, clothes, furniture, office supplies | Water, food, medicine, hygiene supplies |
| Kiro's personality | Friendly household advisor | Reliable disaster-preparedness partner |
| Folder | `apps/homestock/` | `apps/homestock-disaster/` |

## Main features

### Shared by both apps
- Item CRUD (create, edit, delete, list)
- Register items by photographing a receipt (OCR with Tesseract.js). **Accuracy is limited.** It works on synthetic images, but it could hardly read a real receipt photographed at an angle with a phone (skew correction and cropping were not implemented in time). The feature assumes you correct item names and prices on the review screen before saving, and your corrections are learned per household
- Category classification and stock quantities
- Expiry date management with automatic notifications
- Shopping memo (a checklist shared by the family)
- Family sharing with a QR code
- Kiro character speech-bubble UI (with costumes and trivia)
- Three themes (dark / light / Kiro purple)
- Config-driven architecture (app name, features, lines and trivia are switched through JSON)
- Double-submit protection with idempotency keys
- Real-time sync between family members with Socket.io (stock and shopping memo updates appear immediately)

### Architecture diagrams

Diagrams of the container layout, the config-driven mechanism, libraries, the database and the move between apps: [docs/en/architecture.md](docs/en/architecture.md) (Japanese: [docs/07_アーキテクチャ図.md](docs/07_アーキテクチャ図.md); images are in `docs/images/`).

### Shared by both apps (additional)
- Join a household with a QR code (read with the camera; if the camera is unavailable, type the invite code)
- Purchase approval (ask the family to approve an expensive purchase; they approve or reject it. The amount threshold is set in the config)
- Receipt reading improvements: contrast correction before upload, an OCR progress display, and per-household learning of the item names and categories you corrected on the review screen, applied to the next scan (**on photos of real receipts the accuracy did not improve and the text was still mostly unreadable**. The progress display and the learning do work)
- A 404 page for pages that do not exist (supports all three themes)
- English / Japanese interface switch (no extra library: a small dictionary keyed by the Japanese sentence; the server returns Kiro's lines, notifications and errors in the chosen language through the `Accept-Language` header; app texts live in `apps/<id>/messages.en.json`)

### HomeStock only
- Monthly expense summary (versus the previous month, by category, large purchases. Aggregated from the purchase history recorded at registration time)
- Deal-site manager (a list of favorite links shared by the household)

### HomeStock Disaster only
- Stock sufficiency by household size x days (per category and overall, "N more days of supply")
- Evacuation bag checklist
- PWA offline support (stock list, sufficiency and the evacuation bag can be viewed even when the network is down)

## Tech stack

| Component | Technology |
|---|---|
| Frontend | React 19 + TypeScript + Vite 6 + Tailwind CSS v4 |
| Backend | Node.js 22 + Express + TypeScript |
| Database | PostgreSQL 16 |
| OCR | Tesseract.js 5 |
| Realtime | Socket.io |
| Auth | JWT + bcrypt |
| Containers | Podman (docker-compose compatible) |

## Setup

```bash
# 1. Prepare the environment file (DB password and JWT secret. Be sure to change them to your own values)
cp .env.example .env        # Windows: copy .env.example .env

# 2. Start (PostgreSQL + Backend + Frontend come up)
podman compose up -d --build

# 3. Access
# Frontend: http://localhost:5173
# Backend:  http://localhost:3001
# In WSL, use the WSL IP instead of localhost
```

`.env` is not tracked by git. The backend will not start if `JWT_SECRET` is not set.

### Production (AWS Lightsail)

One server can publish both apps over HTTPS. See [docs/en/deployment-lightsail.md](docs/en/deployment-lightsail.md) (Japanese: [docs/06_Lightsailデプロイ手順.md](docs/06_Lightsailデプロイ手順.md)).

```bash
cp .env.prod.example .env.prod   # edit the values
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

### Switching apps (development)

The app that runs is decided by the folder under `apps/`. Start the shared `docker-compose.yml` with the app's own `compose.yml` layered on top.

```bash
# HomeStock (home use). This is the default even if you layer nothing
podman compose -f docker-compose.yml -f apps/homestock/compose.yml up -d --build

# HomeStock Disaster
podman compose -f docker-compose.yml -f apps/homestock-disaster/compose.yml up -d --build
```

**To run both apps at the same time**, start HomeStock as above, then add the disaster app on separate ports (the database is shared).

```bash
podman compose -f docker-compose.disaster-dev.yml up -d --build
# HomeStock: screen :5173 / API :3001    Disaster: screen :5174 / API :3002
# To stop: podman compose -f docker-compose.disaster-dev.yml down   (do not add -v)
```

**One account works in both apps.** Accounts are shared. Households, stock and shopping memos are separate for each app. The button at the top of the screen (labeled "<app name>へ", or "切替" on narrow screens) opens the other app without logging in again. It uses a one-time code valid for 60 seconds and for one use, and the code is carried after the `#` in the URL, so it does not appear in server logs. Which apps you can move between is set by `relatedApps` in the config, and the destination URL by the environment variable `APP_URLS`. If there is no URL the button is not shown, and each app also works on its own.

Register each item in only one of the apps (registering it in both counts it twice). Stock you also use day to day (rolling stock) should be registered as disaster stock.

The app name, icon and feature visibility reach the screen through the backend's `GET /api/config`. For the details of each app, see [apps/homestock](apps/homestock/README.md) and [apps/homestock-disaster](apps/homestock-disaster/README.md) (both in Japanese).

### Test data for development

After recreating the database, or before checking behavior or recording a demo, you can load sample stock and shopping memos in one go (Node.js 18 or later is required).

```bash
node scripts/seed-dev.mjs

# If you run in WSL, give the WSL IP
API_URL=http://172.28.37.127:3001 node scripts/seed-dev.mjs    # Windows: run set API_URL=... first
```

- It detects which app is running (HomeStock / Disaster) and loads the data in `apps/<app>/seed.json`.
- Running it many times does not duplicate data with the same name.
- Expiry dates are created as "N days from today", so expiry warnings appear whenever you run it.
- By default it loads into the demo account `demo@example.com` / `demo1234`. To load into your own account, set `SEED_EMAIL` and `SEED_PASSWORD`.
- To avoid loading into a public server by mistake, it aborts when the target is anything other than a local or internal network address.

## Skeleton Crew

On top of the shared template (`backend/`, `frontend/`), you only place per-app settings, and apps with completely different purposes come out. The code has no app-specific branches. All differences are read from `apps/<app>/config.json`.

```
apps/
├── homestock/                ← App 1: for the home
│   ├── config.json           Settings (this is the app itself)
│   ├── seed.json             Sample data
│   └── compose.yml           Start-up settings for development
└── homestock-disaster/       ← App 2: for disaster preparedness
    ├── config.json
    ├── seed.json
    └── compose.yml
```

What changes:
- App name and icon
- Default categories (created automatically when a household is created)
- Alert rules (thresholds, enabled or disabled)
- Enabled feature flags
- Kiro's line templates (variations per personality)

## Project structure

```
HomeStock/
├── .kiro/                  # Kiro steering docs, specs, hooks
├── apps/                   # The two apps (settings, sample data, start-up settings)
│   ├── homestock/
│   └── homestock-disaster/
├── deploy/                 # For production (Caddy, DB initialization)
├── scripts/                # Development scripts (test data, verification, hooks)
├── docs/                   # Design docs and operations logs (Japanese); docs/en/ has English versions
├── backend/                # Node.js + Express
│   ├── src/
│   │   ├── routes/         # API routers
│   │   ├── middleware/     # Auth, household, idempotency, error handler
│   │   ├── lib/            # Errors, notification generation
│   │   ├── config/         # DB connection, app config loading
│   │   └── db/init.sql     # All table definitions
│   └── Dockerfile
├── frontend/               # React + Vite
│   ├── src/
│   │   ├── pages/          # Screen components
│   │   ├── components/     # Shared UI (Kiro character, navigation, etc.)
│   │   ├── api/            # API client
│   │   ├── hooks/          # Auth, Costume, Theme contexts
│   │   └── lib/            # Idempotency keys, etc.
│   └── Dockerfile
├── docker-compose.yml
├── LICENSE                 # MIT
└── README.md
```

## How Kiro was used

This project was developed with the Kiro IDE. How it was used is recorded in `.kiro/`. The steering, spec and hook files are written in Japanese.

### Steering
`.kiro/steering/開発ルール.md` holds the coding conventions (structured errors, parameterized queries, idempotency keys) and the config-driven policy (no app-specific branches in shared code), so that Kiro's implementations do not drift from them.

### Specs
`.kiro/specs/` holds the **requirements, design and tasks** of the features written before implementation.

| spec | Content |
|---|---|
| [disaster-stock](.kiro/specs/disaster-stock/) | Disaster: stock sufficiency and the evacuation bag checklist |
| [expense-summary](.kiro/specs/expense-summary/) | HomeStock: monthly expense summary |

(The repository also contains specs for `deal-links`, `ocr-improvements`, `offline-mode`, `purchase-approval` and `qr-join`.)

Writing the specs exposed design problems before implementation. For example, if expenses were totaled from item quantities, spending would shrink every time something is eaten. So the design records the purchase history separately at the time of purchase.

Features built before these specs (authentication, stock, OCR, shopping memo, realtime sync and so on) were implemented in conversation with Kiro from the design documents in `docs/`, and have no spec.

### Hooks
`.kiro/hooks/` holds hooks that prevent problems that actually happened during development.

| Hook | What it prevents |
|---|---|
| `security-gate-before-push` | Secrets, dangerous code or vulnerable dependencies reaching GitHub as they are. It checks before `git commit` / `git push` and blocks if it finds a problem. The agent fixes the finding and runs again (PreToolUse) |
| `verify-on-agent-stop` / `verify-subagent-work` | Work reported as done while type checks or tests do not pass. Runs when the agent stops (Stop) and when a subagent stops (SubagentStop), and has the agent fix failures |
| `spec-task-preflight` / `spec-task-verify` / `spec-task-trace` | Starting a spec task in an unprepared environment, marking it done without verification, or finishing without checking against the acceptance criteria (PreTaskExec / PostTaskExec) |
| `confirm-volume-delete` | Registered accounts and stock data silently disappearing through `compose down -v`. It blocks the command. Only when the user agrees can it be run again with `ALLOW_VOLUME_DELETE` added |
| `schema-and-deps-reminder` | Changes to `init.sql` not reaching an existing DB, and forgetting to rebuild the container after a `package.json` change |
| `check-app-config-on-save` | After changing `apps/*/config.json` / `seed.json`: mismatched `features` keys between the two apps, missing required keys, seed categories that do not exist in the config (stock would not be loaded). Checked mechanically by a script (also part of the verification at Stop) |
| `app-config-consistency` | Checks that need judgment and that the script cannot do (reflecting changes in the types, app-specific logic creeping in) |
| `session-context` | Losing the current state of work when the session changes. At session start it gives the agent the git status, the container status and the spec task progress (SessionStart) |

Whether a hook actually ran can be checked in `.kiro/hooks.log` (not tracked by git; it records only the time, hook name and result, never the command contents). Checks that depend on save events may not fire when the agent writes a file through the shell, so the same checks are also included in the verification at the end of work. The security check runs at `git commit` / `push`, so it does not depend on how a file was written.

The hook scripts are in `scripts/hooks/` and have unit tests (`node --test scripts/hooks/*.test.mjs`). The security check covers API keys, private keys, URLs with credentials, a tracked `.env`, string concatenation into SQL, `eval`, unrestricted CORS, disabled TLS verification, and `npm audit` (high or above). A false-positive line can be excluded with `security-gate:ignore`.

### Other
- **Parallel work**: screens and APIs were split between subagents and built in parallel.
- **Verification**: fixing the problems found by a security review, checking OCR with images that imitate real receipts, and checking the production layout (two apps, an HTTPS reverse proxy, OCR without network access) were also done together with Kiro.

## License

MIT

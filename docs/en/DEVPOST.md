# HomeStock · Kiroween 2026 submission

## Devpost form

**Category** — Skeleton Crew. Select any optional bonus only if the entrant meets its requirements.

**Tagline** — Know what to eat first and how long emergency supplies will last. Two household apps share one configurable inventory template.

**Project story** — A loaf of bread expires tomorrow. A family of four needs a week of emergency supplies. Both problems start with the same inventory, but the decisions are different. HomeStock helps a family use food in time, share a shopping list and understand spending. HomeStock Disaster turns quantities into days of coverage, identifies the first supply to run out and keeps a go-bag checklist available offline after the first visit.

**How we used Kiro** — We built both apps in the Kiro IDE. The disaster-stock spec established a common unit for each category so that a bottle count can be converted into days of drinking water. When switching apps once opened the wrong household, we added a steering rule requiring both user ID and app ID in every household lookup. A save hook checks that both configs declare the same feature keys. Seven specs, eleven hooks and the steering document are in the repository.

**Built with** — TypeScript, React, Vite, Express, PostgreSQL, Socket.io, Tesseract.js, Service Workers, Caddy and AWS Lightsail.

| Form field | Value |
|---|---|
| Working applications | [HomeStock](https://home.54-79-28-109.sslip.io/login) and [HomeStock Disaster](https://bousai.54-79-28-109.sslip.io/login) |
| Source | [Public repository](https://github.com/rita1109/kiroween2026_HomeStock), MIT license |
| Demo video | Upload the [approved 2:59 MP4](video/HomeStock-Kiroween.mp4) to public YouTube and paste its watch URL. [English captions](video/HomeStock-Kiroween.en.srt) |
| Private testing instructions | Use the two judge emails in the testing section below. Enter their actual password in the private form field. |

**Judge walkthrough** — Sign in as Judge One. Open Shopping to see the shared list, then open Spending. Tap Switch to enter the disaster app. Open Stock sufficiency to compare coverage against the four-person, seven-day goal. Open the go-bag checklist. For the approval flow, use Judge Two in a separate browser profile.

[Official rules and optional prize requirements](https://kiroween.devpost.com/rules)

## Project name

**HomeStock (おうちストック) and HomeStock Disaster (おうちストック 防災)**, built from one template.

## Tagline

One config-driven stock-management template that produces two apps: one for everyday household stock, one for disaster-preparedness stockpiles.

## Category

Skeleton Crew

---

## Inspiration / the problem

Stock management at home and a disaster stockpile are the same kind of problem: you keep a set of things, each with a quantity and an expiry date, and you need to know when something runs low or expires. The goals are different.

| | HomeStock | HomeStock Disaster |
|---|---|---|
| Purpose | Everyday savings and convenience | Safety in an emergency |
| How often it is used | Every day | Periodic check (for example once a month) |
| Logic of its own | Expense tracking | Required amount by number of people x number of days |
| Design emphasis | Online use | Offline use (PWA) |

The design document (`docs/00_全体設計書.md`) states the intent: abstract "inventory management" into one template, and make a completely different app by swapping only the category definitions, alert rules and the lines the Kiro character says. This is what we built, and we built two apps from it to test whether the template really is general.

A disaster stockpile also has a known weakness: it expires unnoticed. The disaster app warns about expiry 7 days ahead (the home app: 3 days) so that stock can be eaten and replaced (rolling stock).

---

## What it does

Both apps are used on a phone or a computer in a browser. **The interface is available in English and Japanese.** A language switch is on the login, register and settings screens; the first visit follows the browser's language, and the choice is remembered. The screens, Kiro's lines, notifications and error messages follow the chosen language. Names stored in the database when a household is created (category names, evacuation-bag items) are saved in Japanese and shown in English through a lookup, so a name you type yourself is shown as you typed it.

### Shared by both apps
- Register and log in (JWT, bcrypt). The same account works in both apps.
- Create a household or join one with an invite code or a QR code. The family shares the same stock.
- Item create, edit, delete and list, with categories and quantities.
- Expiry and low-stock notifications, generated from thresholds in the config.
- Shopping memo shared by the household.
- Real-time sync between family members (Socket.io).
- Receipt registration by photo (OCR with Tesseract.js, Japanese and English). It shows a review screen where you fix item names, prices and categories. Your corrections are remembered per household and applied to the next scan. **The OCR accuracy on real photos is poor; see "Limitations".**
- Purchase approval: you request approval for a purchase with a reason, and another household member approves or rejects it. You cannot approve your own request. The amount at which the app suggests a request is set in the config (30,000 yen for HomeStock, 10,000 yen for Disaster).
- The Kiro character with speech bubbles, three costumes (default, Halloween, Christmas) and daily trivia.
- Three themes (dark, light, Kiro purple).
- A 404 page for unknown pages.
- Move to the other app with one button, without logging in again.

### HomeStock only
- Monthly expense summary: total, change from the previous month, by category, large purchases. It is computed from a purchase history recorded when an item is registered, so using up or deleting stock does not change past spending.
- Deal-site manager: a list of links the household shares. Only `http` and `https` links are accepted.

### HomeStock Disaster only
- Stock sufficiency: the household's number of people and target days are set, and the app shows per category and overall how many days the stock covers. Water, food and hygiene supplies have a per-person per-day amount in the config (6 bottles of 500 ml, 3 meals, 5 toilet uses). Medicine has no fixed amount, so it is left out of the calculation and the screen says so.
- Evacuation bag checklist, created once with default items from the config.
- Offline view (PWA): once opened, the stock list, sufficiency, evacuation bag, shopping memo and notifications can be viewed without a network. Editing is not possible offline.

---

## How the Skeleton Crew template works

The shared code in `backend/` and `frontend/` has no app-specific branches. An app is a folder:

```
apps/
├── homestock/            config.json, seed.json, compose.yml
└── homestock-disaster/   config.json, seed.json, compose.yml
```

- **`config.json` is the app.** It holds the app name and icon, the categories (with keywords for suggesting a category from an OCR line, and, for the disaster app, the per-person per-day amount and unit), the alert rules (low stock, expiry days, approval threshold, target days), the feature flags, the evacuation bag defaults, PWA settings, and Kiro's personality, lines and trivia.
- **Feature flags** (`features`) decide what exists. The home app turns on `costTracking` and `dealLinks`. The disaster app turns on `personCalculation`, `checklist` and `offline`. Both turn on `shoppingMemo` and `purchaseApproval`. When a flag is off, the API route returns 404 and the screen route is not registered.
- **The backend reads one config file** selected by the environment variable `APP_CONFIG`. In production the same Docker image is started twice with different `APP_CONFIG`, and Caddy routes by host name. The frontend gets the name, icon, features, categories and lines from `GET /api/config`.
- **Kiro's lines come from the config.** Warnings, greetings and screen-specific messages are templates such as `{item}` and `{days}` filled in at run time.
- **A hook checks the template's contract.** `scripts/hooks/check-app-config.mjs` checks that both apps declare the same feature keys, that required keys exist, and that every seed category exists in its config.
- **Accounts are shared, households are per app.** The `users` table is common. A household belongs to one app (`households.app_id`), so one person can have a household in each app, and an invite code only works in the app that issued it. Every household lookup goes through `findHouseholdId(db, userId, appId)`.
- **Hand-off between apps.** The "Switch" button asks the current app's backend for a one-time code (256-bit random, stored only as a hash, valid 60 seconds, one use, bound to the target app). The browser opens the other app with the code in the part of the URL after `#`, so it is not sent to any server or written in an access log. The other app redeems it for a login. If the person is already logged in as a different user, the app asks for confirmation first (a guard against login CSRF). Which apps appear is set by `relatedApps` in the config and the `APP_URLS` environment variable. With no URL, the button is hidden and each app works alone.
- **One item belongs in one app.** Registering the same thing in both apps would count it twice. Rolling stock that is also used daily should be registered in the disaster app.

Diagrams: `docs/en/architecture.md`.

---

## How we built it

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, axios, socket.io-client, html5-qrcode, qrcode.react, a Service Worker with Cache Storage for offline |
| Backend | Node.js 22, Express, TypeScript, pg, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, Socket.io, Tesseract.js |
| Database | PostgreSQL 16, with an idempotent migration runner (`backend/src/db/migrations/`) applied at start |
| Containers | Podman (docker-compose compatible) for development; Docker Compose and Caddy 2 in production |
| Hosting | One AWS Lightsail instance (Sydney, 2 vCPU, 2 GB), HTTPS from Let's Encrypt, `sslip.io` host names |
| Verification | `node:test` with `tsx`, API check scripts, Playwright (Chromium) and axe-core run in a separate container |

API responses use one shape, `{ success: true, data }` or `{ success: false, error: { code, message } }`. Handlers throw `fail(code, message)` and one error handler formats it. SQL is always parameterized. Side-effecting POSTs accept an `Idempotency-Key` header.

---

## How Kiro was used

The project was developed with the Kiro IDE (`README.md`). The sections below separate what the repository shows from what it does not.

### IDE, CLI, Web, Crew
- **Kiro IDE:** used for the whole project.
- **Kiro CLI, Kiro Web and Kiro Crew: not used.** We built everything in the IDE. One hook (SubagentStop) is documented as supported only on Kiro CLI v3, so we added a Stop hook that does the same job in the IDE.

### Spec-driven development
Seven specs in `.kiro/specs/`, each with `requirements.md`, `design.md` and `tasks.md`, written before the implementation of that feature:

| Spec | Feature |
|---|---|
| `disaster-stock` | Stock sufficiency and the evacuation bag checklist (Disaster) |
| `expense-summary` | Monthly expense summary (HomeStock) |
| `deal-links` | Deal-site manager (HomeStock) |
| `offline-mode` | PWA offline view (Disaster) |
| `purchase-approval` | Purchase approval (both) |
| `qr-join` | Join a household by QR code (both) |
| `ocr-improvements` | OCR preprocessing, progress display, learning from corrections |

Writing the specs changed the design before any code existed. Examples from `docs/operations/2026-12.md`:
- Totaling expenses from item quantities would make spending fall every time something is eaten, so purchases are recorded as a snapshot in `purchase_history`.
- For the disaster app, "number of items" and "amount per person per day" must use the same unit, so each category declares its unit (for example, water in 500 ml bottles).
- The offline design in the design document used IndexedDB. The spec changed it to a Service Worker that stores responses in Cache Storage, so adding an API does not require new save and load code for each screen.

Features built before the specs were started (authentication, stock, first version of OCR, shopping memo, realtime sync) were built in conversation from the documents in `docs/` and have no spec.

Some tasks in `tasks.md` remain unchecked, mostly checks that need a person or a device: viewing the three themes and phone width by eye, an airplane-mode test, and scanning a QR code with a real camera.

### Agent hooks
Eleven hook definitions are in `.kiro/hooks/`, and their scripts are in `scripts/hooks/` with unit tests (the operations log records 28). Each hook exists because of a problem that actually occurred:

| Hook | Trigger | Purpose |
|---|---|---|
| `security-gate-before-push` | PreToolUse | Before `git commit` / `git push`, scans for secrets, string-concatenated SQL, `eval`, open CORS, disabled TLS verification, and runs `npm audit` (high or above). Blocks on a finding. |
| `confirm-volume-delete` | PreToolUse | Blocks `compose down -v` and `volume rm` after registered accounts disappeared during development. |
| `verify-on-agent-stop`, `verify-subagent-work` | Stop, SubagentStop | Run type checks and backend tests when the agent stops. Skipped if the source has not changed. After three failures within 30 minutes it warns instead of blocking, so it cannot loop forever. |
| `spec-task-preflight`, `spec-task-verify`, `spec-task-trace` | PreTaskExec, PostTaskExec | Check the environment before a spec task, run type check and tests after it, and ask the agent to match the task against the acceptance criteria and mark criteria it did not check as unverified. |
| `check-app-config-on-save` | PostFileSave | Mechanical check of both `config.json` and `seed.json` files. |
| `app-config-consistency` | PostFileSave (agent prompt) | The judgment part of the config check, which a script cannot do. |
| `schema-and-deps-reminder` | PostFileSave (agent prompt) | Reminds that `init.sql` changes do not reach an existing database, and that `package.json` changes need a container rebuild. |
| `session-context` | SessionStart | Gives the agent the git state, running containers and spec task progress. |

Evidence that they ran: `.kiro/hooks.log` (not committed; it records only time, hook name and result) has 92 entries from 2026-12-02 to 2026-12-04. By count: `security-gate` 27 (24 ok, 3 blocked), `verify-project` in Stop mode 48 (13 passed, 35 skipped because nothing changed), `check-app-config` 16 (12 ok, 4 reported problems), `session-context` 1.

One lesson is recorded in the operations log: a hook attached to a file-write tool does not fire when the agent writes a file through the shell. We therefore repeated the same checks in the Stop hook, and the security check runs at `git commit` / `git push`, which does not depend on how the file was written.

### Steering docs
`.kiro/steering/開発ルール.md` (Japanese) holds the project rules: stack, coding conventions (ESM, strict TypeScript, parameterized SQL, the response shape, `fail()`), the config-driven policy, the account-versus-household rules (always look up a household with `findHouseholdId`), how to change the database (migration files, never `down -v` on a running database), the theme rule (CSS variables only), and container notes (the backend does not auto-restart in WSL volumes).

The file has no `inclusion` setting, so it is included in every session (the default). It is visible to the agent as a workspace rule, and the agent followed it: for example, new code reads app differences from the config instead of branching on the app, every household lookup goes through `findHouseholdId`, and the development database was never reset. The rules grew as problems appeared: the account and household section and the migration section were added after the shared-account work, and the "never run `down -v`" rule after registered accounts were lost.

### Features we did not use
We did not use **custom agents**, **MCP**, **property-based testing** or **Kiro powers**. The repository has no `.kiro/agents/`, no MCP configuration and no property-based test; all tests are example-based (`node:test` through `tsx`). Some screen and API work was split among the agent's built-in subagents and run in parallel, but we did not define any custom agent.

### Other ways Kiro was used
- Fixing the problems found in a security review, checking OCR with images that imitate receipts, and checking the production layout, together with Kiro.

---

## New project

- **This is a new project for the hackathon.** The repository's operations log starts on 2026-11-30 ("initial setup: project created, Phase 1 template skeleton"), inside the submission period (Oct 30 to Dec 4, 2026). The design documents in `docs/` were also written during the period.
- **Third-party code:** open-source libraries only, listed under "Built with". No pre-existing code from another project is included.

---

## Challenges

All of these are recorded in `docs/operations/2026-12.md`.

- **Receipt OCR on a real photo.** Receipts drawn as images read well. A real convenience-store receipt photographed at an angle with a phone came back almost unreadable (an item name came out as "5の 3で 99ウ"). Preprocessing (grayscale and brightness stretch) did not handle the skew, the carpet in the background or the thin thermal-paper text. We designed an experiment to compare cropping, deskewing and binarization with several Tesseract modes, but ran out of time to collect photos, so it was not run. We chose not to build a product-name dictionary, because the output was too far from the real text for a dictionary to repair. The feature is therefore a review-and-correct flow, not an accurate reader.
- **The accessibility audit found problems we had assumed were fine.** The design document said contrast was checked. When we ran axe-core over every screen in both apps, three themes (99 screens), 60 of the 99 failed, almost all on color contrast. White text on the orange accent was 2.8:1 against a required 4.5:1. The accent color is also used for text on dark backgrounds, so one color could not satisfy both. We added a separate fill color for buttons and changed 19 files. After the fix all 99 screens pass the automated check, in Japanese and again in English (99 and 99). Automated checks find only part of the problems. Keyboard-only use, screen reader behavior and tab order were not checked.
- **The "Switch app" button asked for a confirmation on the first visit.** The browser check for the English interface moved from one app to the other and landed on a confirmation dialog, not inside the app. The dialog is a guard against login CSRF (someone else's link logging you into their account), and it was shown even when the browser had no login at all, where there is nothing to overwrite. Each app has its own domain, so a first visit always has an empty login. We now confirm only when a different user is already logged in. The language chosen in one app is also carried over in the URL, because the two domains do not share local storage.
- **A layout bug that only showed on a phone.** With a long item name, the quantity and the delete button were pushed off the screen at 375 and 390 px, and could not be used. There was no horizontal scrollbar, so it was easy to miss by eye. The fix was `min-w-0` on the flex child so `truncate` can work. We extended the responsive check to count controls that lie outside the screen.
- **Idempotency keys stored failures.** The first version recorded every response, including 400 and 500. After a user fixed the input and resent with the same key, the old error was returned. It now records only successful responses. The current backend scopes each key by household, user and operation. A transaction commits the write and its replay record together. Eight simultaneous submissions in a local regression check created one item.
- **Email case sensitivity.** On a phone, the first letter is often capitalized, so the same person registered as a different email and could not log in. Emails are now stored in lower case and compared with `lower()`, and accounts created earlier with capitals still work. A simultaneous double registration, which used to return 500, now returns 409.
- **Shared accounts exposed a household mix-up.** The household lookup used to be "the user's first household". With one account in both apps, the home household appeared in the disaster app. We added `households.app_id`, routed every lookup through one function, and checked the existing development data after taking a `pg_dump` backup first.
- **The time zone changed which month a purchase belonged to.** The server runs in UTC, so a purchase on the morning of the first day of a month in Japan counted as the previous month. "This month" is now decided in the app's time zone (`APP_TIMEZONE`, default `Asia/Tokyo`).
- **A full review found input validation gaps.** Arrays, huge numbers, decimals, impossible dates and long strings reached the database and caused 500 errors, and update (PUT) had weaker checks than create (POST). One shared validator now returns 400. Item create and update did not check that the category belonged to the caller's household; it does now.
- **Production build missed the SQL files.** `tsc` does not copy `.sql` files into `dist`, so the migrations were missing in the production image. `Dockerfile.prod` now copies them.

---

## What we verified, and honest limitations

### What was verified (from the operations log)
- Backend unit tests: 87 passed in the December 5 local recheck. Script tests and hook tests run separately.
- API check scripts against a running backend, for both apps: stock sufficiency and checklist (34 checks), expenses (32), deal links (28), purchase approval (35), shared accounts and app switching (27), and a hardening script for validation, idempotency and authorization (66).
- Browser checks in headless Chromium (Playwright, in a container) against the production layout: offline behavior (28 checks), OCR flow (23), the accessibility audit (99 screens pass after fixes), and the responsive check (2 apps x 4 widths).
- December 5 local npm audit: frontend and backend production dependencies reported zero findings. After updating tsx, the rebuilt backend also reported zero findings with development dependencies included. Production builds resolve dependencies again.
- Production layout (Caddy, two backends, one database) was started and checked locally, and both apps respond on the public server.

### Limitations
- **Receipt OCR (Tesseract.js) works on synthetic images but was poor on a real photographed receipt.** It is a review-and-correct flow with per-household learning of corrections, not an accurate reader. Skew correction and cropping are not implemented. We cannot say that the preprocessing or the learning improved accuracy on real receipts. We only verified that the mechanisms work.
- **The JWT is stored in `localStorage`.** A cross-site scripting bug could steal it. It is valid for 7 days and cannot be revoked on the server.
- **No penetration test was done.** The security measures (rate limits, validation, parameterized SQL, the hand-off design, a dependency audit) came from our own review and automated checks.
- **No Content Security Policy** is set on the web server. Inline styles in the frontend could break if we added one, and there was no time to test it.
- **The registration form reveals which emails are registered** ("already registered").
- **QR camera scanning was not verified on a real device.** The scanning logic and the fallback to typing the invite code were checked in a browser, but reading a QR code from a live camera was not.
- **Offline mode was not verified on a real device** (airplane mode). It was checked in headless Chromium by taking the network offline.
- **Accessibility:** only the automated check was done; keyboard-only use and screen readers were not tested.
- **The public demo server is a small single VPS** (one Lightsail instance with 2 GB of memory, which also runs the database and OCR). It has no automatic backup and no monitoring. Registration is open to anyone.
- **The English interface is new.** It was checked by an automated browser test that opens 22 screens in each app in English and finds no Japanese text left (53 checks), by API checks for the server-side English (42 checks for HomeStock, 43 for Disaster), and by a run on the public server with the judge account (13 checks). A native English speaker has not reviewed the wording. Kiro's lines were translated by the project itself. Items you type are never translated.

---

## Testing instructions for judges

### Public demo

| App | URL |
|---|---|
| HomeStock (home) | https://home.54-79-28-109.sslip.io |
| HomeStock Disaster | https://bousai.54-79-28-109.sslip.io |

**Test accounts** (the same two accounts work in both apps; enter the password in the private "testing instructions" field of the Devpost submission form, which only the judges and organizers can see, and is not stored in this public repository):

| | Email |
|---|---|
| Judge One | `judge@homestock.example` |
| Judge Two | `judge2@homestock.example` |

Both accounts are already in the same household in each app and the apps hold sample data (items, a shopping list, deal links, last month's purchases, a 4-person x 7-day stockpile target, a go-bag checklist). **Judge Two has one purchase request waiting for approval in each app**, so you can try the approval flow with two browser windows: Judge One makes requests, Judge Two approves or rejects. (You cannot approve your own request.)

You can also register your own account (name, email, a password of at least 8 characters). Registration is open. Please do not enter personal information; receipt images are not stored, but treat the demo as a public test server. If the sample data was changed by an earlier visitor, register your own account to start from an empty household.

### Language
The interface is in English or Japanese. A browser set to English opens in English on the first visit. To change it, use the **English / 日本語** switch on the login and register screens, or in Settings. The language you choose is kept when you move to the other app.

### Suggested flow (about 10 minutes, English interface)

The screens are designed for a phone. On a computer, a narrow browser window (about 390 px wide) looks closest to the design.

1. **HomeStock:** open the home URL and log in as Judge One. The **Home** tab shows Kiro's speech bubble, items that expire soon, low stock, this month's spending versus last month, and the approval card.
2. **Look around:** **Stock** lists the items. **Shopping** is the shared shopping list. The **Deals** card opens the deal-link list (example links only). The **Spending** card opens the monthly summary.
3. **Add an item:** **Stock** → **+** → **Add manually**. Enter a name, a category, a quantity, an expiry date within a few days and a **Unit price** in yen. Kiro reacts on the Home tab, and the item appears in the expiry alerts. A purchase of 30,000 yen or more makes Kiro suggest a purchase approval.
4. **Switch app (no password needed):** press **Switch** at the top right. You arrive in HomeStock Disaster logged in as the same user, in the same language. The household and stock of the home app are separate, which is intended: the account is shared, the households are not.
5. **Stock sufficiency (Disaster):** the **Stock sufficiency** card shows how many days the stock covers for 4 people and a 7-day goal, per category and overall, with Kiro's advice. **Change people and target days** edits the household size and the goal. Medicine is shown as excluded because it has no per-person amount.
6. **Go-bag checklist (Disaster):** open **Go-bag checklist**. Tick items and watch the progress.
7. **Offline (Disaster):** open the stock list, **Stock sufficiency** and the checklist once while online. Then switch the browser to offline (Chrome DevTools: Network → Offline) and reload. The pages still open, with a banner saying it is offline and view-only. Offline mode works only on the public server, not in the development setup.
8. **Purchase approval:** log in as Judge Two in a second browser profile or a private window, open **Purchase approval** → **Pending**, and **Approve** or **Reject** the waiting request, with an optional comment. Judge One then gets a notification under **Alerts**. In Judge One's window, **Purchase approval** → **Request** creates a new request that Judge Two can answer. You cannot approve your own request.
9. **Invite a family member (optional):** open **Family**. It shows the invite code and a QR code. In a new account, **Join a household** accepts the code (a code works only in the app that issued it). **Scan a QR code to join** needs a camera, so the code box is the easier way.
10. **Receipt scan (optional, limited):** **Stock** → **+** → **Add by photo**. Upload a clear, flat image of a Japanese receipt. Expect to correct the item names and prices on the review screen. Accuracy on photographs is poor (see the limitations above).

### Run it locally

Requirements: Podman (or Docker) with Compose, and Node.js 18 or later for the sample-data script. We developed and checked the development setup with Podman.

```bash
git clone https://github.com/rita1109/kiroween2026_HomeStock.git
cd kiroween2026_HomeStock

# 1. Environment file. Change the values: the DB password and the JWT secret
cp .env.example .env        # Windows: copy .env.example .env

# 2. HomeStock (PostgreSQL + backend + frontend)
podman compose -f docker-compose.yml -f apps/homestock/compose.yml up -d --build
#   Frontend http://localhost:5173   Backend http://localhost:3001
#   (in WSL, use the WSL IP instead of localhost)

# 3. Optional: HomeStock Disaster at the same time, on other ports, sharing the database
podman compose -f docker-compose.disaster-dev.yml up -d --build
#   Frontend http://localhost:5174   Backend http://localhost:3002
#   Stop it with: podman compose -f docker-compose.disaster-dev.yml down   (do not add -v)

# 4. Optional: sample data (stock and shopping memos) for the running app
node scripts/seed-dev.mjs
#   Default account: demo@example.com / demo1234. It refuses to run against a public server.
```

`JWT_SECRET` must be set, or the backend will not start. To run only the disaster app, use `apps/homestock-disaster/compose.yml` in step 2 instead. To publish both apps with HTTPS on one server, see `docs/en/deployment-lightsail.md`.

Tests:

```bash
# Backend unit tests, inside the running backend container
podman exec homestock-backend-1 npm test
# Hook script tests (repository root, needs Node.js on the host)
node --test scripts/hooks/*.test.mjs
```

---

## Built with

**Languages and runtime:** TypeScript 5.7, Node.js 22, SQL, CSS

**Frontend** (versions as declared in `frontend/package.json`):
- React ^19.0.0, react-dom ^19.0.0
- react-router-dom ^7.1.0
- Vite ^6.0.0, @vitejs/plugin-react ^4.3.0
- Tailwind CSS ^4.0.0 (@tailwindcss/vite)
- axios ^1.7.0
- socket.io-client ^4.8.1
- html5-qrcode ^2.3.8
- qrcode.react ^4.2.0

**Backend** (pinned in `backend/package.json`):
- express 4.22.3
- pg 8.13.1
- socket.io 4.8.1
- tesseract.js 5.1.1
- jsonwebtoken 9.0.2
- bcryptjs 2.4.3
- helmet 8.0.0
- cors 2.8.5
- express-rate-limit 7.5.0
- tsx 4.23.15 (development and tests)

**Infrastructure:** PostgreSQL 16, Caddy 2 (HTTPS, reverse proxy, static files), Podman and Docker Compose, AWS Lightsail, Let's Encrypt, sslip.io

**Verification tools** (run in a separate container): Playwright 1.49.1 (Chromium), axe-core 4.10.2, `node:test`

**Kiro features used:** specs, hooks, steering (see "How Kiro was used")

---

## What's next

- Fix receipt OCR for real photos: detect and crop the receipt, correct the skew, binarize, and compare Tesseract modes on a set of real photos. This is the experiment we designed but did not run.
- Move the JWT out of `localStorage` (for example an HttpOnly cookie) and add server-side revocation, and add a Content Security Policy.
- Verify QR scanning and offline mode on real phones.
- Finish a keyboard and screen-reader pass for accessibility.
- A feature to move an item from one app to the other (not built; the current rule is one item in one app).
- Offline editing that queues changes and sends them later, and a monthly reminder to check the stockpile.
- Automatic database backup and basic monitoring on the server.
- A third app from the same template, to test it further.
- More languages: the translation lives in small dictionary files and one overlay file per app, so adding a language does not touch the screens.

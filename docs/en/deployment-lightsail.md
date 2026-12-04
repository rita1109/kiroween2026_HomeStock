# Deploying to Lightsail

日本語版: [../06_Lightsailデプロイ手順.md](../06_Lightsailデプロイ手順.md)

These are the steps to publish "HomeStock" (おうちストック) and "HomeStock Disaster" (おうちストック 防災) from a single Lightsail instance.

```
        Internet
             │ 80 / 443
        ┌────▼─────┐   Routed by host name
        │   web    │   home.example.com    → backend-home
        │ (Caddy)  │   bousai.example.com  → backend-disaster
        └────┬─────┘   Serves the screens and HTTPS (certificates are obtained automatically)
   ┌─────────┴─────────┐
   │ backend-home      │ backend-disaster │   Same image, only the config JSON differs
   └─────────┬─────────┘
        ┌────▼─────┐
        │    db    │   One homestock database (shared by the two apps)
        └──────────┘
```

Accounts (`users`) are shared by the two apps, so the same email and password log in to either one. Households, stock and shopping memos are separate for each app (`households.app_id`). You move between the apps with the "<app name>へ" button on the screen (a one-time code, so there is no need to log in again). The destination URLs are `HOME_URL` / `DISASTER_URL` in `.env.prod`.

Only ports 80 and 443 are published. The database and the backends cannot be reached from outside the server.

## 0. Decide first

| Item | Content |
|---|---|
| Domain | You need two host names (for example `home.example.com` and `bousai.example.com`). To get an HTTPS certificate, the site must be reachable by name. |
| Plan | 2 GB of memory or more is recommended (OCR, the database and the build use it). This is an estimate; I did not measure it in a local environment. If the build is killed on a smaller plan, add swap. |

If you have no domain, you can also use a name such as `home.<IP address separated by hyphens>.sslip.io` (for example, if the IP is `203.0.113.10`, use `home.203-0-113-10.sslip.io`). Because it is a shared domain, certificate issuance may hit rate limits. For a public submission, your own domain is more reliable.

## 1. Prepare Lightsail

1. Create an instance (OS: Ubuntu 24.04 LTS is assumed).
2. Create a **static IP** and attach it to the instance (so the IP does not change on restart).
3. In the networking firewall, allow **TCP 80 and TCP 443** (leave 22 as the default; if possible, restrict it to your own IP).
4. In DNS, point the **A records** of the two host names at the static IP. It takes a few minutes or more to take effect.

## 2. Install Docker on the server

```bash
ssh ubuntu@<static IP>

curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit   # Log in again so that docker can be used without sudo
```

## 3. Place the app

**Shortcut (when using sslip.io)**: a script does steps 2 to 4 in one command. It installs Docker, creates 2 GB of swap, generates `.env.prod` (the password and `JWT_SECRET` are made from random numbers on the server and are not shown on the screen), then builds and starts the app. It is safe to run any number of times.

```bash
git clone https://github.com/rita1109/kiroween2026_HomeStock.git
cd kiroween2026_HomeStock
bash deploy/bootstrap-lightsail.sh <static IP>
# If the certificate cannot be obtained, run over HTTP only:
#   SCHEME=http bash deploy/bootstrap-lightsail.sh <static IP>
```

If you use your own domain, or want to check each step by hand, follow the steps below.

```bash
ssh ubuntu@<static IP>
git clone https://github.com/rita1109/kiroween2026_HomeStock.git
cd kiroween2026_HomeStock

cp .env.prod.example .env.prod
nano .env.prod
```

The values to put in `.env.prod`:

| Variable | Content |
|---|---|
| `POSTGRES_PASSWORD` | Generate with `openssl rand -hex 24` (do not use `-base64`: it can produce `/` and `+`, which break the database connection URL) |
| `JWT_SECRET` | Generate with `openssl rand -hex 32` (the app will not start unless it is at least 32 characters) |
| `HOME_HOST` / `DISASTER_HOST` | The domain name only (no `https://`) |
| `HOME_URL` / `DISASTER_URL` | The public URL, including `https://` |

`.env.prod` is not tracked by git. **Do not show it to others or paste it into a chat.**

## 4. Start

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
```

The first build takes a few minutes. You are done when both backends are `healthy` and `web` is running.

## 5. Check that it works

1. Open `https://<HOME_HOST>`. The HomeStock login screen (🏠) appears.
2. Open `https://<DISASTER_HOST>`. HomeStock Disaster (🛡️) appears.
3. In each one, register a new account, create a household, and check that the categories are those of that app (food and so on / water, food and so on).
4. Open it on a phone and try photographing a receipt (OCR).

If the certificate cannot be obtained, look at `docker compose ... logs web`. In most cases DNS does not point at the static IP, or ports 80 and 443 are not open.

## 6. Update, stop and back up

```bash
# Update (pull the latest code and rebuild)
git pull
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# Logs
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f backend-home

# Stop (data remains)
docker compose --env-file .env.prod -f docker-compose.prod.yml down

# Database backup (one database for the two apps)
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db \
  pg_dump -U homestock homestock > backup.sql
```

- **Do not use `down -v`.** It deletes the database data and the obtained certificates. Certificate issuance is rate limited, so after deleting them you may not be able to get them again.
- A Lightsail **snapshot** also works as a backup. It is a good idea to take one before going public and before large changes.
- The schema (`init.sql`) is applied **only to an empty database at first start**. When you change a table, add idempotent SQL to `backend/src/db/migrations/`. Unapplied files are applied automatically when the backend starts (recorded in `schema_migrations`). Take a `pg_dump` or a snapshot before applying.

## 7. Notes for going public

- **Receipt images are not stored on the server** (it only reads them and returns candidates). A receipt is still personal information, so think about how it will be used before other people use the app.
- Anyone can register. That is fine for a public demo for judging, but stop the service or restrict registration when the period ends.
- Rate limits are applied to failed logins, registration and OCR (per IP address).
- Check and manage costs with the Lightsail pricing page and AWS Budgets (budget alerts). An instance and a static IP that you delete are not billed.

## 8. What is not included yet

| Item | Status |
|---|---|
| Automatic database backup | Only manual `pg_dump` or snapshots |
| Schema migrations | Supported (`backend/src/db/migrations/`, applied automatically at start. Backup before applying is manual) |
| Monitoring and alerts | Not supported (check with `docker compose ps` and `logs`) |
| Where the JWT is stored | Still localStorage (XSS countermeasures are future work) |

# Deploying Sathi on a VPS

This puts the existing Express + Prisma backend, the React web app, Postgres,
and HTTPS on one server. No Firebase account or Cloud Run billing is needed.

## What you need

- Ubuntu 22.04 or 24.04 VPS, **2 GB RAM recommended** (1 GB works for a small instance).
- Public IPv4 address.
- Ports **22, 80 and 443** open.
- A domain or subdomain. If you do not have one yet, use a free
  `sslip.io` hostname that points at the server IP:
  `sathi.203.0.113.10.sslip.io` (replace with the real IP).

## 1. Point DNS at the server

In your domain registrar, create an `A` record:

```
sathi.yourdomain.com  ->  YOUR_SERVER_IP
```

Wait for DNS to propagate. `sslip.io` needs no setup.

## 2. Install Docker on the VPS

SSH in as root and run:

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
apt install -y ufw unzip
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

## 3. Upload the project

On your Windows PC, from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-vps.ps1
scp release/sathi-vps.tar.gz root@YOUR_SERVER_IP:/opt/
```

On the VPS:

```bash
mkdir -p /opt/sathi
tar -xzf /opt/sathi-vps.tar.gz -C /opt/sathi
cd /opt/sathi/deploy
cp .env.production.example .env
nano .env
```

Fill in:

- `SATHI_DOMAIN` — for example `sathi.yourdomain.com` (no `https://`).
- `POSTGRES_PASSWORD` — long random letters and numbers only.
- `JWT_SECRET` — generate with `openssl rand -base64 48`.
- `GOOGLE_CLIENT_ID` — the existing web + Android client IDs.

Coins are sold by approved money loaders for cash. There is no payment gateway to
configure.

Save with `Ctrl+O`, `Enter`, `Ctrl+X`.

## 4. Start the stack

```bash
docker compose up -d --build
docker compose ps
```

The first build takes a few minutes. Then check:

```bash
curl https://YOUR_DOMAIN/api/health
```

You should see `"ok":true` and `"database":"postgresql"`.

Open `https://YOUR_DOMAIN` in a browser. Caddy obtains the HTTPS certificate
automatically.

## 5. Seed the starter data

The database starts empty. Run the seed once:

```bash
docker compose exec api npm run db:seed -w server
```

This **resets all data** and creates the starter accounts (creator, member and admin)
with **new** credentials printed to the console. Copy the admin credentials somewhere
safe and change them after first login. Do not run the seed again after real users sign
up.

## 6. Google Sign-In

In Google Cloud Console -> APIs & Services -> Credentials -> your Web OAuth
client, add the production origin:

```
https://YOUR_DOMAIN
```

The Android OAuth client stays the same. If you later use Play App Signing, add
the new SHA-1 to that Android client.

## 7. Money loaders

The compose file points `PUBLIC_URL` and `APP_URL` at `https://YOUR_DOMAIN`, so app
links and notifications use the production domain automatically.

Approve money loaders and give them coin stock from the admin console, or with:

```bash
# approve a loader (userId comes from GET /api/admin/loaders)
curl -X PATCH https://YOUR_DOMAIN/api/admin/loaders/USER_ID \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"approved","wholesaleRate":100,"retailRate":120,"loaderCode":"KTM01"}'

# give them 5,000 coins of stock
curl -X POST https://YOUR_DOMAIN/api/admin/loaders/USER_ID/stock \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"coins":5000}'
```

No merchant account, API key or callback URL is required.

## 8. Build the APK against the VPS

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl https://YOUR_DOMAIN
```

The APK now has a permanent API URL and works on any network.

## Updating the app

Upload a new archive, extract it over the old source, and rebuild:

```bash
cd /opt/sathi
tar -xzf /opt/sathi-new.tar.gz -C /opt/sathi
cd deploy
docker compose up -d --build
```

`deploy/.env` is not in the archive, so your secrets and domain are preserved.

## Useful commands

```bash
cd /opt/sathi/deploy

docker compose ps                 # status
docker compose logs -f api        # API logs
docker compose logs -f caddy      # HTTPS/proxy logs
docker compose restart api        # restart API only
docker compose down               # stop everything (data stays)
```

## Backups

Postgres data and uploads live in Docker volumes. Back them up regularly:

```bash
cd /opt/sathi/deploy
mkdir -p /root/sathi-backups
docker compose exec -T db pg_dump -U sathi sathi > /root/sathi-backups/db-$(date +%F).sql
docker run --rm -v sathi_uploads:/data -v /root/sathi-backups:/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

Copy the backups off the server. A nightly cron job is strongly recommended.

## Troubleshooting

- **Certificate fails**: DNS must already point at the server, and ports 80/443
  must be open. Check `docker compose logs caddy`.
- **502 from Caddy**: the API is still starting or crashed. Check
  `docker compose logs api`.
- **Database connection errors**: make sure `POSTGRES_PASSWORD` contains only
  letters and numbers, then `docker compose up -d --build`.
- **Images missing after redeploy**: uploads are in the `sathi_uploads` volume;
  do not run `docker compose down -v`.
- **Google sign-in fails**: the production origin is missing from the OAuth
  client, or the server cannot reach Google.

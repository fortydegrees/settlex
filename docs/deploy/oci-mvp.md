# OCI MVP Deployment

SettleHex runs on one OCI host. Caddy serves the site and routes game sockets, timers and presence requests to the game service. PostgreSQL stores accounts and archived matches in the existing `settlex-postgres-prod` volume. Active games live in the game server’s memory and end when it restarts. [Production Compose](../../infra/docker-compose.prod.yml) · [Caddy routes](../../infra/Caddyfile)

## Before a release

Obtain explicit deployment approval. Run `pnpm release:status` against the intended base and complete the checks it lists. New public release-note copy needs separate approval. Identify the commit that will ship and choose the release path before restarting the game service.

- **GitHub Actions.** Manually dispatch `deploy-prod` on the intended `main` commit. The workflow validates the approved release notes, migrates a disposable PostgreSQL database, runs `pnpm verify` and builds both production images. It then connects to the VM over SSH. The VM fetches the branch and proceeds only if its head still matches the SHA that passed verification. A push to `main` by itself leaves production running the previous release. [Workflow](../../.github/workflows/deploy-prod.yml)
- **Fast release.** After local verification and deployment approval, `pnpm deploy:prod:fast` runs the Git deployment script over the `settlehex-oci` SSH alias in `/srv/settlex`. The default source is the current `origin/main`. Use the manual Actions path for changes that need the clean build and database checks. [Git deployment script](../../infra/scripts/deploy-prod-from-git.sh)

## Host setup

Install Git, Docker Engine with the Compose plugin, and curl. The deployment user needs Docker access and read access to the Git remote. Use a dedicated application directory such as `/srv/settlex`. The first checkout preserves unrelated files and stops if existing files conflict with the checkout.

Create `.env.prod` in the application directory. Set the following values for the production installation.

| Purpose | Required settings |
| --- | --- |
| Public routing | `SITE_HOST` (bare hostname, e.g. `settlehex.com`), `PUBLIC_APP_URL`, `NEXT_PUBLIC_GAME_SERVER_ORIGIN` |
| Authentication | `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` |
| Database | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL` (reachable from the containers) |
| Internal game API | `GAME_SERVER_INTERNAL_URL` (normally `http://game:8080`) |
| Match alerts | `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` |

Keep the original VAPID signing key stable. The app derives the public key for
browser subscriptions and delivery from `VAPID_PRIVATE_KEY` (unpadded base64url).
The deployment scripts still require the `VAPID_PUBLIC_KEY` entry.

Keep optional OAuth credentials in an owner-only `.env.auth` beside
`.env.prod`. Only the web service reads this file. Leave it absent to run
without provider sign-in. A provider appears in `/api/auth/options` when both
its client ID and secret are present. Register the exact web redirect for
each client on the configured `BETTER_AUTH_URL` origin.

| Provider | Web redirect | Server settings |
| --- | --- | --- |
| Google | `https://settlehex.com/api/auth/callback/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Discord | `https://settlehex.com/api/auth/callback/discord` | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |

To enable the email code endpoints, apply migration `0020_sign_in_email_limits.sql`
and set `SETTLEHEX_OCI_EMAIL_COMPARTMENT_ID` in `.env.auth` to the OCID of
`SettleHexMail`. The web service submits to OCI Email Delivery in London using
the instance principal. The `SettleHexMailSender` dynamic group matches a
single instance ID. If replacing the host, update that rule to the new ID.
Keep `SettleHexSignInMail` restricted to `APPROVED_SENDER_USE` for
`login@mail.settlehex.com`. Check that the sender is active, SPF is configured
and DKIM signing is active before testing with an authorised recipient.
The `emailOtp` flag in `/api/auth/options` reports configuration only.

Point the apex domain at the host and allow public HTTP and HTTPS on ports 80 and 443. Add a DNS-only CNAME from `www` to `settlehex.com` so Caddy can obtain a certificate for both names. Use `SITE_HOST=settlehex.com` without a scheme or trailing slash. Keep the public app and auth origins on `https://settlehex.com`.

After deployment, check both `curl -I 'http://www.settlehex.com/about?from=share'` and `curl -I 'https://www.settlehex.com/about?from=share'`. Each should return a single 308 redirect to `https://settlehex.com/about?from=share`. Lobby and game IDs must survive the redirect too.

Configure SSH access for the operator and the selected deployment path. GitHub Actions reads the repository secrets `OCI_HOST`, `OCI_USER`, `OCI_SSH_KEY` and `OCI_APP_DIR`.

Create the external model directory named by `SETTLEHEX_BOT_MODELS_DIR` (default `/srv/settlex-models`). Both app services mount this directory read-only. If bot play is enabled, provision its verified model selection before starting those services. [Model setup and rollback](../agent/BOT_MODELS.md)

## What runs on the VM

1. The Git wrapper checks the required settings and tracked checkout state, fetches the target and checks the expected SHA when one was supplied. On schema or dependency changes it backs up the current database before replacing an existing checkout.
2. Compose builds the web and game images locally. The candidate game image runs its bot preflight.
3. The script waits for PostgreSQL, writes a private SQL dump under `backups/` (or `SETTLEHEX_DB_BACKUP_DIR`), then runs migrations from the candidate web image.
4. Compose starts the web and game services, recreates the proxy, and checks the homepage, auth options, socket handshake, timer route and idle acknowledgement route. Inspect the command exit status and these probes before declaring the release live. [Deployment script](../../infra/scripts/deploy-prod.sh)

For a local installation, use the separate contributor instructions and disposable database recipe. [Getting started](../getting-started.md)

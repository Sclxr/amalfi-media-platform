# Architecture

One Next.js App Router app. Admin and portal are route areas, not separate deployments.

```text
app.amalfimedia.xyz  ->  Next.js
  /admin             staff shell
  /portal            client shell
  /_next             Next.js assets on this host

amalfimedia.xyz      ->  existing public site, untouched
```

There is no `basePath` and no `assetPrefix`. Pages are real URL segments. Asset URLs are root-relative (`/_next/...`), which is correct because the app has its own host. A Playwright check requests `/admin/login` with `Host: app.amalfimedia.xyz` and asserts the HTML does not contain `/_amalfi/`.

```mermaid
flowchart LR
  staff[Staff browser] --> appHost[app.amalfimedia.xyz]
  client[Client browser] --> appHost
  appHost --> next[Next.js]
  next --> db[(Postgres)]
  next --> r2[(R2 private bucket)]
  public[amalfimedia.xyz] --> site[Public site files]
```

## Layers

- UI reads through server functions. Route handlers and server actions parse with Zod.
- Services enforce permissions and write `LeadActivity` plus `AuditLog` for CRM changes.
- `clientScope()` only exposes orders, invoices, galleries, and properties, and every query includes the client id from the session.
- Clients who open `/admin` get 404. Staff who open settings get 404. Revenue is omitted for staff.

## Auth

Better Auth with the Prisma adapter, database sessions, and argon2id (`memoryCost` 19456 KiB, `timeCost` 2, `parallelism` 1). Registration cannot set `role`; new accounts are clients. Admin and staff sessions expire in 12 hours. Client sessions expire in 7 days. Cookies are `httpOnly`, `SameSite=Lax`, and `Secure` with a `__Host-amalfi` prefix when `APP_URL` is https.

Optional TOTP is on `/admin/account`. Login accepts an authenticator code when 2FA is enabled.

Login is limited to 5 attempts per 15 minutes per account and IP. The custom login, OTP, password-reset, and invite limiters share the Postgres `rateLimit` table with Better Auth. Client IP is taken from `X-Real-IP`, or from the rightmost `X-Forwarded-For` hop. Password reset is limited to 3 per hour.

## Pay before download

`Gallery.requirePaid` defaults to true. `Client.allowUnpaidDownloads` is the admin-controlled trusted exception. `galleryDownloadDecision()` allows a full download when the gallery does not require payment, the client is trusted, or the invoice is `PAID` or `PARTIALLY_REFUNDED`. A `REFUNDED` invoice locks downloads even for a trusted client unless staff also set `trustedAfterRefund`. Partial refunds keep downloads unlocked, and the portal invoice and gallery say so.

## Marketing email

`marketingSendDecision()` returns blocked unless `APP_ENV` is `production` and `EMAIL_MARKETING_ENABLED` is true. `parseEnv()` also refuses to boot a non-production process when the flag is true. There is no campaign sender yet. The gate is what a later sender must call. The lead bot API is draft-only: it can file and look up realtors and save a campaign draft, and it cannot send. See `docs/BOT_API.md`.

## Staging isolation

`APP_ENV=staging` requires:

- `STAGING_GATE` defaults to `on`. `off` skips the staging password on every path. It does not skip admin or portal session checks.
- `STAGING_BASIC_AUTH` as `username:password` when the gate is `on`, checked before `/admin` and admin APIs. `/portal` (including login, invite, gallery preview, and download) and `/api/auth` skip that password. Gallery files still require a signed-in client.
- Stripe keys, if set, to be `sk_test_` / `pk_test_`
- `S3_BUCKET`, if set, to include `staging`
- `DATABASE_URL` not to look like a production database name

The whole app sends `X-Robots-Tag: noindex` and `robots.txt` disallows `/`.

## Future VPS

Nginx gets a new server block for `app.amalfimedia.xyz` that proxies to `127.0.0.1:3100`. The existing `amalfimedia.xyz` server block is not edited. See `infra/nginx/` and `docs/DEPLOYMENT.md`. Next.js 16 calls this edge file `src/proxy.ts` (the old `middleware.ts` name). It only checks that a session cookie exists. Layouts and services do the real authorization.

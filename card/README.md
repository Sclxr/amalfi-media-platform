# Eathen Stroupe digital business card

Standalone static site for [https://eathen.amalfimedia.xyz](https://eathen.amalfimedia.xyz). It is opened mainly by tapping an NFC wristband. This folder is independent of the Next.js app, the `landing/` site, Prisma, and `deploy/`.

The built files live in `card/dist`. A deploy can copy that folder as-is. Rebuild only when the source in `card/src` changes.

## Contact facts used on the card

These values come from the existing project, plus the Instagram URL Eathen supplied for this card.

| Fact | Value | Source |
| --- | --- | --- |
| Name, title, company, location, industry | Eathen Stroupe, Founder & Photographer, Amalfi Media, Orlando, Florida, Real Estate Photography & Media Production | Requested card identity; company and location also in `landing/src/site.config.ts` and `src/app/privacy/page.tsx` |
| Phone | (321) 246-6018 / +13212466018 | `landing/src/site.config.ts` |
| Email | eathen@amalfimedia.xyz | `landing/src/site.config.ts` |
| Website | https://amalfimedia.xyz | `landing/src/site.config.ts` |
| Portfolio | https://amalfimedia.xyz/portfolio/ | `landing/src/pages/portfolio.astro` |
| Booking | https://amalfimedia.xyz/book/ | `landing/src/pages/book.astro` |
| Instagram | https://www.instagram.com/amalfi.photography/ (`@amalfi.photography`) | Provided by Eathen for this card. `landing/src/site.config.ts` still has an empty `socials` list |
| Logo / favicon | AMALFI·MEDIA wordmark and `favicon.svg` | `landing/src/components/Header.astro`, `landing/public/favicon.svg` |
| Colors and fonts | Gold `#c9a45c` / `#e3c887` on `#0a0a0a`, Manrope and Big Shoulders Display | `landing/src/styles/global.css`, `landing/src/layouts/Base.astro` |
| Photos | Hero twilight exterior and portfolio stills | `landing/src/assets/` |

Omitted because they are not in the repository: headshot (`site.about.headshot` is `null`), LinkedIn, other social profiles, street address. Instagram is on the card from the URL Eathen provided.

## Local build

```bash
cd card
pnpm install --ignore-workspace
pnpm build
pnpm serve
```

Preview: `http://127.0.0.1:4173`.

`pnpm build` writes optimized AVIF, WebP, and JPEG images, favicons, the Open Graph image, the vCard, and `index.html` into `card/dist`.

## Namecheap DNS

In Namecheap, open Domain List, then Manage for `amalfimedia.xyz`, then Advanced DNS. Add this record and leave the existing `amalfimedia.xyz`, `www`, `app`, and `staging` records unchanged.

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| A Record | eathen | 51.222.137.181 | Automatic |

Wait until `eathen.amalfimedia.xyz` resolves to `51.222.137.181` before requesting the certificate.

## Deploy on the OVH VPS

SSH in as `root@vps-4ae272d6` (`51.222.137.181`). Nginx is already installed. The repo is already cloned at `/opt/amalfi`. These commands add only the card site. They do not change `/var/www/amalfimedia.xyz`, `/var/www/test.amalfimedia.xyz`, the staging app, or the production app.

Update the checkout, then copy the already-built static files:

```bash
cd /opt/amalfi && GIT_SSH_COMMAND="ssh -i ~/.ssh/amalfi_deploy" git pull
sudo mkdir -p /var/www/eathen.amalfimedia.xyz /var/www/letsencrypt-eathen
sudo find /var/www/eathen.amalfimedia.xyz -mindepth 1 -delete
sudo cp -a /opt/amalfi/card/dist/. /var/www/eathen.amalfimedia.xyz/
sudo chown -R www-data:www-data /var/www/eathen.amalfimedia.xyz
```

If you prefer to rebuild on the VPS instead of using the committed `card/dist` files:

```bash
cd /opt/amalfi/card && pnpm install --ignore-workspace && pnpm build
sudo find /var/www/eathen.amalfimedia.xyz -mindepth 1 -delete
sudo cp -a /opt/amalfi/card/dist/. /var/www/eathen.amalfimedia.xyz/
sudo chown -R www-data:www-data /var/www/eathen.amalfimedia.xyz
```

On a first install the Let’s Encrypt files do not exist yet, so enable an HTTP-only site, request the certificate, then install the HTTPS config from the repo.

```bash
sudo tee /etc/nginx/sites-available/eathen.amalfimedia.xyz >/dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name eathen.amalfimedia.xyz;
    root /var/www/eathen.amalfimedia.xyz;
    index index.html;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt-eathen;
        default_type text/plain;
    }

    location = /eathen-stroupe.vcf {
        default_type text/vcard;
        charset utf-8;
        add_header Content-Type "text/vcard; charset=utf-8" always;
        add_header Content-Disposition 'attachment; filename="Eathen-Stroupe.vcf"' always;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
sudo ln -sfn /etc/nginx/sites-available/eathen.amalfimedia.xyz /etc/nginx/sites-enabled/eathen.amalfimedia.xyz
sudo nginx -t
sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/letsencrypt-eathen -d eathen.amalfimedia.xyz
sudo cp /opt/amalfi/card/nginx/eathen.amalfimedia.xyz.conf /etc/nginx/sites-available/eathen.amalfimedia.xyz
sudo nginx -t
sudo systemctl reload nginx
```

Confirm the card, the vCard MIME type, and that the other sites were left alone:

```bash
curl -I https://eathen.amalfimedia.xyz/
curl -I https://eathen.amalfimedia.xyz/eathen-stroupe.vcf
curl -I https://amalfimedia.xyz/
curl -I https://staging.amalfimedia.xyz/
```

The vCard response must include `Content-Type: text/vcard` and `Content-Disposition: attachment; filename="Eathen-Stroupe.vcf"`.

NFC wristband URL: `https://eathen.amalfimedia.xyz/?utm_source=nfc`

QR URL: `https://eathen.amalfimedia.xyz/?utm_source=qr`

Share and canonical URLs stay `https://eathen.amalfimedia.xyz/` with no UTM parameters. The page stores the UTM values on `document.documentElement.dataset.source` and `window.__amalfiCard` and does not send them anywhere.

## Nginx notes

The example server block is `card/nginx/eathen.amalfimedia.xyz.conf`. Static root: `/var/www/eathen.amalfimedia.xyz`. Gzip is on. `index.html` is cached for 60 seconds. Hashed images, fonts, and icons are cached for 30 days. `.vcf` is served as `text/vcard` with an attachment filename. Security headers are set on the HTTPS server.

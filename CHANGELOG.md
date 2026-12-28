# Changelog

## 0.33.0 — 2026-12-28

### Changed

- Client portal Phase 3 keeps invite link previews generic, asks the realtor to type the listing email, and puts forgot-password and reset-password in the same auth chrome as sign-in. Home shows five recent orders. Galleries, invoices, and orders use empty states. The lightbox is taller on a phone, dialogs trap focus, and gallery plus invoice notices use status banners. Nav says Galleries, refunded invoices use a Refunded badge, and detail pages have breadcrumbs. Preview watermarking stays on. The health probe still returns only `{ ok: true }`.

## 0.32.0 — 2026-12-28

### Changed

- Client portal Phase 2 validates booking dates, ZIP codes, and travel, shows live package and add-on prices, and rate-limits requests. Invoices list Travel and Discount, and the receipt shows method, fee, refunds, and Zelle. Archived orders stay hidden on direct URLs. Media-only jobs are labeled, scheduled shoots show the local time and photographer first name, and staff notes stay off the portal unless marked client-visible. A full refund locks trusted downloads until staff re-enable them. Dispute lock and win keep order collection in step with the invoice. Gallery ZIP proxy timeout is 300 seconds.

## 0.31.0 — 2026-12-28

### Changed

- Client portal Phase 1 closes public password signup, claims invites only after mailbox proof, and creates a Client only after verification. Invoice pages show the card fee, Zelle, and Checkout return banners. Draft invoices stay hidden. Gallery ZIP downloads stream, and each photo has its own download. Archived clients and unlinked client sign-ins see a closed-account screen. The Next.js framework upgrade stays on its own branch.

## 0.30.0 — 2026-12-26

### Changed

- Staff screens say Realtor for pipeline records and Client only for portal accounts. Billing is the one name for invoices. Listing create and edit share every property type. Templates open from the list for editing. Empty lists and notices use the same chrome. Archive and API-key revoke ask first. Invoice detail uses a status badge. Forgot-password and reset-password include the theme toggle. Unused overview charts and leftover gallery helpers are gone. Campaign send stays unavailable.

## 0.29.0 — 2026-12-26

### Added

- Availability hours and blackouts can be edited and deleted. Catalog can create packages, add-ons, and travel zones. A listing can assign a photographer, and Shoots shows that name. Staff and audit pages are permission-gated. Clients have a detail record. Due follow-ups appear on Today. Photos-only jobs are media-only orders. Editing can move to ready for delivery. Republish reuses an unused invite. Gallery uploads stay photo-only. Campaigns can be cancelled. Tasks default to the signed-in user.

## 0.28.0 — 2026-12-26

### Changed

- The listing is the job hub. `/admin/orders` and `/admin/orders/[id]` redirect there. Today shows counts, view-all links, draft quotes, and separate photo queues. Shoots can move by day, week, month, and date. Search finds realtors, listings, invoices, and orders. Lists paginate. Admin loading, error, forbidden, and 404 states stay inside `/admin`.

## 0.27.0 — 2026-11-24

### Added

- The lead bot can file a brokerage, source, tags, a note, and a stable external id, and it can look leads up. A suppressed or do-not-contact email is skipped. Soft-deleted matches stay hidden. Bot routes are limited per key and are allowed through the staging password. Unsubscribe marks the matching realtor do-not-contact. The bot still cannot send.

## 0.26.0 — 2026-11-15

### Changed

- A listing leads with its photo, address, realtor, and status, and one next action: upload, deliver, send or resend the quote, mark Zelle paid, or view downloads. Invite, edit, and the other steps sit in Actions. Price is a summary with one Edit price sheet. List checkboxes stay hidden until Select. A realtor page shows the timeline and listings, with notes and follow-ups in sheets. Billing lists the property address first.
- Listing cards use a camera mark when there is no cover, a round actions control on the photo, and one status pill. The extra line is the shoot date, the unpaid total, or Paid. A listing without a cover keeps a small thumbnail beside the title. On a phone the next action and Actions share one row.

## 0.25.0 — 2026-11-15

### Added

- Send quote is one step from Today, the listing, and a booked shoot. The email shows the listing total, the card total, and Zelle with no fee, and it opens the existing pay screen. A quote is marked sent only after Send. Today’s unpaid rows can resend that quote or mark Zelle paid, with undo.

## 0.24.0 — 2026-11-13

### Added

- New shoot is one page. Save creates the realtor when needed, the listing, the scheduled time, and a draft quote. Today, Shoots, and an empty calendar open that page. Marking a shoot scheduled records the time even when no appointment existed yet.

## 0.23.0 — 2026-11-13

### Changed

- Admin home is Today: upcoming shoots, unpaid listings, and galleries that still need to be sent, with New shoot, Send quote, and Upload photos. The sidebar and phone bar follow those jobs. Breadcrumbs use the listing address or the person's name. Status labels stay in plain words.
- Today fits a phone. Street lines wrap, empty shoot days stay a short card, and thumbnails use a cover photo or a camera mark.

## 0.22.0 — 2026-11-05

### Added

- Public Terms and Privacy pages describe accounts, galleries, Stripe and Zelle payments, downloads, and what the business keeps on file. They are linked from the portal, sign-in, and payment screens. Shared links use an Amalfi title, description, and image, and the favicon is a black and gold mark.

## 0.21.0 — 2026-11-03

### Changed

- The client gallery leads with the photos. A tap opens the watermarked preview, and Close or Escape leaves it. The payment card lists the listing price, the card fee, the card total, and Zelle. Orders and galleries are tappable cards with the address on its own line. Sign-in and the email code use the black header.

## 0.20.0 — 2026-11-03

### Changed

- Admin lists of realtors, brokerages, orders, and invoices become cards on a phone, with the actions on the card. Listing tabs stay on screen. The photo viewer fits and closes with Escape. Reordering uses a drag handle. Deleting asks you to type DELETE.

## 0.19.0 — 2026-11-03

### Changed

- The app uses a black, warm-white, and gold theme. Buttons, inputs, and checks are sized for a thumb. Admin and the client portal keep a black header, and phones get a bottom bar so the main sections stay one tap away.
- The header search control is named “Open search” so it stays separate from a page’s own Search button.

## 0.18.0 — 2026-11-03

### Added

- Card checkout adds a separate card processing fee so the listing price remains after Stripe's fee. The default is 2.9% plus 30 cents ($120.00 becomes $123.89). Zelle is offered at the listing price. An admin can record or reverse that Zelle payment, which unlocks or locks downloads and emails a receipt.

## 0.17.0 — 2026-11-01

### Added

- `STAGING_GATE=off` skips the staging basic-auth password. The default stays `on`, and a missing password still fails closed. Admin pages still require an admin session.

## 0.16.0 — 2026-10-31

### Added

- Realtors can sign in on the portal and on a gallery invite with a 6-digit email code. The code expires in 10 minutes. A successful code marks the email verified. An invite code attaches the existing client and does not create a second one. Password sign-in still works. Admin sign-in stays password-based.
- Staging basic auth no longer covers `/portal` or `/api/auth`. `/admin` still requires it.

## 0.15.0 — 2026-10-31

### Added

- Staging can deliver transactional mail when `EMAIL_TRANSACTIONAL_ENABLED` and `EMAIL_STAGING_SEND` are both true. `EMAIL_STAGING_ALLOWLIST` limits recipients to listed addresses or domains; an empty list still sends to everyone. Development and test stay preview-only. Marketing email stays off outside production.
- The listing page can send the gallery invite and shows whether it was emailed, logged only, or failed. The audit records the attempt without the invite token.

## 0.14.0 — 2026-10-31

### Fixed

- The preview watermark uses the outlines of the bundled DejaVu Sans file, so the words render without fontconfig. The lettering is a light diagonal tile with a thin dark edge. `pnpm previews:backfill -- --force` rewrites the blank bars.

## 0.13.0 — 2026-10-31

### Fixed

- Portal thumbnails never serve the original. A missing preview is generated or the image is not found. The watermark is a tiled diagonal "AMALFI MEDIA · PREVIEW" that stays readable on bright photos. `pnpm previews:backfill -- --force` runs in the production container and rewrites existing previews.

## 0.12.0 — 2026-10-31

### Added

- Transactional email uses Resend or SMTP when production is configured, and only logs a preview otherwise. Marketing email stays disabled. Publishing a gallery emails a single-use invite. Verification, password reset, and payment receipts use the same sender.
- The gallery has a Buy button and an invoice link. Checkout returns to that gallery with a paid confirmation.

## 0.11.0 — 2026-10-31

### Added

- A listing has a single-use invite link an admin can copy. Signing up or signing in through it attaches the account to the existing client and keeps the gallery address. Email verification is required. An unverified email does not claim a client by itself. Client emails are unique.

## 0.10.0 — 2026-10-31

### Added

- An order created from a listing can be priced with an active package (including the $120 introductory package), a custom amount, or line items. The invoice is created from that price. A recorded payment or an open invoice blocks a price change.

## 0.9.0 — 2026-10-31

### Fixed

- Stripe checkout is accepted only when the session is paid, the amount and currency match the open invoice, and the session id is the one stored on that invoice. Void and refunded invoices stay unpaid.
- Refunds, disputes, and failed asynchronous payments are applied. A refund or dispute locks downloads again. The newest live invoice on the order is the one that unlocks a gallery, and a partial refund does not.
- Paying an invoice reuses an open Checkout session and does not open a second one when that session is already complete. Invoice numbers retry instead of colliding. Receipt links are read from the charge. Webhook signatures accept every `v1` value and every configured secret.

## 0.8.0 — 2026-10-31

### Added

- Uploads and replacements store a downscaled watermarked preview that is a different file from the original. `pnpm previews:backfill` creates those previews for photos already on disk.
- Client previews require the signed-in realtor, a published gallery, and an active listing. Downloads and ZIP files include every photo, are written to a unique temporary file, and no longer return a reusable media token.
- Moving a listing to another realtor moves the orders, galleries, and invoices with it.

## 0.7.0 — 2026-10-31

### Added

- Listings, orders, realtors, clients, brokerages, campaigns, and import batches can be archived and restored. An Archived filter shows the hidden records.
- Admins can permanently delete a record that has no paid invoice. The confirmation names what will be removed. Photo files are deleted after the database commit. Staff cannot delete.

## 0.6.0 — 2026-10-31

### Added

- The listing page is a header plus Overview, Gallery, Bookings, and Orders & Billing. Edits, delivery, and destructive actions open dialogs.
- Galleries stay with one order. Uploads still use the signed route, including several files with progress. Staff reorder photos by dragging, including with a short press on a touch screen, and can set a cover, replace a photo, and preview what the client sees.
- An unpaid invoice can be voided. A recorded payment is left unchanged, and refunds are not started when Stripe is not configured.

## 0.5.0 — 2026-10-31

### Added

- Admin listings use the existing property records and the CRM realtor. Status, shoot date, and cover photo come from the related order, booking, and gallery.
- A listing page is where staff upload, reorder, delete, and publish photos. The Media menu item now sends people to listings.
- Photo bytes go through the signed upload route. The listing form only sends the file name and storage key. The default limit is 50 MB per file. Next's proxy body clone is 512 MB so a photo is not cut off at 10 MB.

## 0.4.0 — 2026-10-30

### Added

- Stripe Checkout for invoices when keys are set. The app still boots when they are absent and shows billing as not configured. Live keys stay refused outside production.
- Webhook verification, idempotent event storage, invoice pages, and receipt links. Card numbers are not stored.
- Galleries with signed uploads, watermark-free previews, pay-before-download, a trusted-client override, zip download, and an audit row on download.

### Fixed

- A Stripe webhook records the event id in the same transaction as the invoice and payment. A failed update does not consume the event, so Stripe's retry can mark the invoice paid.

## 0.3.0 — 2026-10-30

### Added

- Availability rules, blackout dates, and a day, week, and month bookings calendar.
- Portal booking requests with the $120 introductory package, quote-only drone and video add-ons, and a travel fee from the service area.
- Order lifecycle from requested through quoted, scheduled, shot, editing, and delivered, with history and a quote builder.
- Transactional email templates that preview only outside production.
- `.ics` download for a booking.

## 0.2.0 — 2026-10-30

### Added

- CSV import for realtors and brokerages, with column mapping, email and phone dedupe, a preview, and an error report.
- Follow-up queue, outreach activity on a realtor, and tasks.
- Campaign drafts, segments, templates, admin approval, CAN-SPAM footer (Orlando, FL), one-click unsubscribe, and a suppression list.
- Gmail API client stub. No live Google calls. OAuth plan is in `docs/GMAIL_OAUTH.md`.
- Marketing bot API keys from Settings. Keys can create realtors, notes, and draft campaigns, and cannot send.

## 0.1.0 — 2026-10-30

### Added

- Milestone 1 foundation for the Amalfi Media platform.
- Postgres schema for identity, CRM, catalog, orders, billing, galleries, and audit, including pay-before-download and a per-client trusted exception.
- Better Auth with argon2id, roles, optional TOTP, and rate limits.
- Admin overview, realtor and brokerage CRM, and catalog editing.
- Client portal sign-in, registration, and a dashboard limited to that client's rows.
- Staging isolation checks and a hard block on marketing email outside production.
- Seed data for Amalfi Media in Orlando, including the $120 introductory photography package.

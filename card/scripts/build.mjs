import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const dist = path.join(root, "dist");
const photos = path.join(src, "photos");

const PORTFOLIO = [
  {
    file: "exterior-front.jpg",
    alt: "Front of a tan stucco home with a tile roof, green double doors, palms and a curved driveway",
    caption: "Front exterior",
  },
  {
    file: "kitchen-island.jpg",
    alt: "White cabinets, a dark espresso island with four cream barstools, a wine fridge and wood-look tile floors",
    caption: "Kitchen island",
  },
  {
    file: "aerial-lake.jpg",
    alt: "Drone aerial of a home with a screened pool on a large lot beside a lake and golf-course-style lawn",
    caption: "Lake aerial",
  },
  {
    file: "g1.webp",
    alt: "Living room with a fireplace, white sofas, and dark wood floors",
    caption: "Living room",
  },
  {
    file: "g3.webp",
    alt: "Living room opening through sliding doors to a screened pool",
    caption: "Indoor-outdoor living",
  },
  {
    file: "primary-bath.jpg",
    alt: "Double vanity with dark cabinets, a soaking tub and a sliding door to a private courtyard",
    caption: "Primary bath",
  },
  {
    file: "kitchen-white.jpg",
    alt: "White shaker kitchen with black pulls, stainless appliances and a view into an open living area",
    caption: "White kitchen",
  },
  {
    file: "svc-drone.webp",
    alt: "Aerial view of homes beside water and trees",
    caption: "Aerial neighborhood",
  },
];

function hash(buffer) {
  return createHash("sha256").update(buffer).digest("hex").slice(0, 10);
}

function foldVcard(line) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts = [];
  let offset = 0;
  let first = true;
  while (offset < bytes.length) {
    const limit = first ? 75 : 74;
    let end = Math.min(offset + limit, bytes.length);
    while (end > offset && (bytes[end] & 0xc0) === 0x80) end -= 1;
    const chunk = bytes.subarray(offset, end).toString("utf8");
    parts.push(first ? chunk : ` ${chunk}`);
    offset = end;
    first = false;
  }
  return parts.join("\r\n");
}

async function writeHashed(dir, basename, ext, buffer) {
  const name = `${basename}.${hash(buffer)}.${ext}`;
  await writeFile(path.join(dir, name), buffer);
  return name;
}

async function renderWidths(input, widths, fit) {
  const image = sharp(input, { failOn: "none" }).rotate();
  const meta = await image.metadata();
  const out = [];
  for (const width of widths) {
    if (meta.width && width > meta.width && out.length) continue;
    const resized = sharp(input, { failOn: "none" }).rotate().resize({
      width,
      withoutEnlargement: true,
      fit: fit || "inside",
    });
    const avif = await resized.clone().avif({ quality: 48, effort: 4 }).toBuffer();
    const webp = await resized.clone().webp({ quality: 68 }).toBuffer();
    const jpeg = await resized.clone().jpeg({ quality: 74, mozjpeg: true }).toBuffer();
    out.push({ width, avif, webp, jpeg });
  }
  return out;
}

function pictureHtml({ avif, webp, jpeg, alt, sizes, lazy, fetchpriority, className }) {
  const loading = lazy ? 'loading="lazy" decoding="async"' : 'loading="eager" decoding="async"';
  const prio = fetchpriority ? ` fetchpriority="${fetchpriority}"` : "";
  const cls = className ? ` class="${className}"` : "";
  return `<picture>
              <source type="image/avif" srcset="${avif}" sizes="${sizes}" />
              <source type="image/webp" srcset="${webp}" sizes="${sizes}" />
              <img src="${jpeg.src}" srcset="${jpeg.srcset}" sizes="${sizes}" alt="${alt}" width="${jpeg.width}" height="${jpeg.height}" ${loading}${prio}${cls} />
            </picture>`;
}

async function main() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(path.join(dist, "fonts"), { recursive: true });
  await mkdir(path.join(dist, "media"), { recursive: true });

  const fontFiles = [
    "manrope-latin-400.woff2",
    "manrope-latin-500.woff2",
    "manrope-latin-600.woff2",
    "manrope-latin-700.woff2",
    "big-shoulders-display-latin-800.woff2",
  ];
  for (const file of fontFiles) {
    await copyFile(path.join(src, "fonts", file), path.join(dist, "fonts", file));
  }

  await copyFile(path.join(photos, "favicon.svg"), path.join(dist, "favicon.svg"));

  const markSvg = await readFile(path.join(photos, "favicon.svg"));
  const png32 = await sharp(markSvg).resize(32, 32).png().toBuffer();
  const png180 = await sharp(markSvg).resize(180, 180).png().toBuffer();
  const png192 = await sharp(markSvg).resize(192, 192).png().toBuffer();
  const png512 = await sharp(markSvg).resize(512, 512).png().toBuffer();
  await writeFile(path.join(dist, "favicon-32.png"), png32);
  await writeFile(path.join(dist, "apple-touch-icon.png"), png180);
  await writeFile(path.join(dist, "icon-192.png"), png192);
  await writeFile(path.join(dist, "icon-512.png"), png512);

  const heroSrc = path.join(photos, "hero-2400.webp");
  const heroRenders = await renderWidths(heroSrc, [800, 1200, 1600]);
  const heroAvif = [];
  const heroWebp = [];
  const heroJpeg = [];
  let heroFallback = "";
  let heroW = 1200;
  let heroH = 800;
  for (const item of heroRenders) {
    const avifName = await writeHashed(path.join(dist, "media"), `hero-${item.width}`, "avif", item.avif);
    const webpName = await writeHashed(path.join(dist, "media"), `hero-${item.width}`, "webp", item.webp);
    const jpegName = await writeHashed(path.join(dist, "media"), `hero-${item.width}`, "jpg", item.jpeg);
    heroAvif.push(`/media/${avifName} ${item.width}w`);
    heroWebp.push(`/media/${webpName} ${item.width}w`);
    heroJpeg.push(`/media/${jpegName} ${item.width}w`);
    if (item.width === 1200 || !heroFallback) {
      heroFallback = `/media/${jpegName}`;
      const info = await sharp(item.jpeg).metadata();
      heroW = info.width || heroW;
      heroH = info.height || heroH;
    }
  }

  const heroPicture = pictureHtml({
    avif: heroAvif.join(", "),
    webp: heroWebp.join(", "),
    jpeg: { src: heroFallback, srcset: heroJpeg.join(", "), width: heroW, height: heroH },
    alt: "A house at dusk with warm light in the windows and a landscaped front walk",
    sizes: "(min-width: 720px) 440px, 100vw",
    lazy: false,
    fetchpriority: "high",
  });

  const preloadHeroMatch = heroAvif.find((entry) => entry.includes("hero-800")) || heroAvif[0];
  const preloadHero = `<link rel="preload" as="image" type="image/avif" href="${preloadHeroMatch.split(" ")[0]}" />`;

  const portfolioBits = [];
  for (const shot of PORTFOLIO) {
    const input = path.join(photos, shot.file);
    const renders = await renderWidths(input, [480, 800, 1200]);
    const avif = [];
    const webp = [];
    const jpeg = [];
    let fallback = "";
    let full = "";
    let w = 800;
    let h = 600;
    const stem = shot.file.replace(/\.[^.]+$/, "");
    for (const item of renders) {
      const avifName = await writeHashed(path.join(dist, "media"), `${stem}-${item.width}`, "avif", item.avif);
      const webpName = await writeHashed(path.join(dist, "media"), `${stem}-${item.width}`, "webp", item.webp);
      const jpegName = await writeHashed(path.join(dist, "media"), `${stem}-${item.width}`, "jpg", item.jpeg);
      avif.push(`/media/${avifName} ${item.width}w`);
      webp.push(`/media/${webpName} ${item.width}w`);
      jpeg.push(`/media/${jpegName} ${item.width}w`);
      fallback = `/media/${jpegName}`;
      full = `/media/${jpegName}`;
      const info = await sharp(item.jpeg).metadata();
      w = info.width || w;
      h = info.height || h;
    }
    const picture = pictureHtml({
      avif: avif.join(", "),
      webp: webp.join(", "),
      jpeg: { src: fallback, srcset: jpeg.join(", "), width: w, height: h },
      alt: shot.alt,
      sizes: shot.wide ? "(min-width: 720px) 440px, 100vw" : "(min-width: 720px) 216px, 50vw",
      lazy: true,
    });
    portfolioBits.push(
      `<button class="shot${shot.wide ? " wide" : ""}" type="button" data-shot data-full="${full}" data-caption="${shot.caption}">${picture}</button>`,
    );
  }

  const ogBase = await sharp(heroSrc)
    .rotate()
    .resize(1200, 630, { fit: "cover", position: "centre" })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  const overlay = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a0a0a" stop-opacity="0.15"/>
        <stop offset="1" stop-color="#0a0a0a" stop-opacity="0.82"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <text x="72" y="430" fill="#e3c887" font-family="DejaVu Sans, sans-serif" font-size="22" letter-spacing="4">AMALFI MEDIA</text>
    <text x="72" y="500" fill="#ffffff" font-family="DejaVu Sans, sans-serif" font-size="64" font-weight="700">Eathen Stroupe</text>
    <text x="72" y="548" fill="#f6f4ef" font-family="DejaVu Sans, sans-serif" font-size="26">Founder &amp; Photographer · Orlando, Florida</text>
  </svg>`);
  const og = await sharp(ogBase).composite([{ input: overlay }]).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  await writeFile(path.join(dist, "og.jpg"), og);

  const photoJpeg = await sharp(markSvg).resize(128, 128).jpeg({ quality: 82 }).toBuffer();
  const photoB64 = photoJpeg.toString("base64");
  const vcardLines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Stroupe;Eathen;;;",
    "FN:Eathen Stroupe",
    "ORG:Amalfi Media",
    "TITLE:Founder & Photographer",
    "TEL;TYPE=CELL,VOICE:+13212466018",
    "EMAIL;TYPE=INTERNET:eathen@amalfimedia.xyz",
    "URL:https://amalfimedia.xyz",
    "URL;TYPE=Instagram:https://www.instagram.com/amalfi.photography/",
    "X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/amalfi.photography/",
    "ADR;TYPE=WORK:;;;Orlando;Florida;;United States",
    `PHOTO;ENCODING=b;TYPE=JPEG:${photoB64}`,
    "END:VCARD",
  ];
  const vcard = `${vcardLines.map(foldVcard).join("\r\n")}\r\n`;
  await writeFile(path.join(dist, "eathen-stroupe.vcf"), vcard, "utf8");

  const css = await readFile(path.join(src, "styles.css"), "utf8");
  const js = await readFile(path.join(src, "app.js"), "utf8");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Eathen Stroupe",
    jobTitle: "Founder & Photographer",
    worksFor: { "@type": "Organization", name: "Amalfi Media", url: "https://amalfimedia.xyz" },
    url: "https://eathen.amalfimedia.xyz/",
    email: "eathen@amalfimedia.xyz",
    telephone: "+13212466018",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Orlando",
      addressRegion: "FL",
      addressCountry: "US",
    },
    image: "https://eathen.amalfimedia.xyz/og.jpg",
    sameAs: ["https://www.instagram.com/amalfi.photography/"],
  });

  let html = await readFile(path.join(src, "index.html"), "utf8");
  html = html
    .replace("{{CRITICAL_CSS}}", css)
    .replace("{{APP_JS}}", js)
    .replace("{{HERO_PICTURE}}", heroPicture)
    .replace("{{PRELOAD_HERO}}", preloadHero)
    .replace("{{PORTFOLIO}}", portfolioBits.join("\n            "))
    .replace("{{JSON_LD}}", jsonLd);
  await writeFile(path.join(dist, "index.html"), html);

  await writeFile(
    path.join(dist, "site.webmanifest"),
    `${JSON.stringify(
      {
        name: "Eathen Stroupe · Amalfi Media",
        short_name: "Eathen Stroupe",
        start_url: "/",
        display: "standalone",
        background_color: "#0a0a0a",
        theme_color: "#0a0a0a",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      null,
      2,
    )}\n`,
  );

  await writeFile(path.join(dist, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: https://eathen.amalfimedia.xyz/sitemap.xml\n");
  await writeFile(
    path.join(dist, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://eathen.amalfimedia.xyz/</loc></url>\n</urlset>\n`,
  );
  await writeFile(
    path.join(dist, "404.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not found · Eathen Stroupe</title><style>body{margin:0;min-height:100svh;display:grid;place-items:center;background:#0a0a0a;color:#fff;font-family:system-ui,sans-serif}a{color:#e3c887}</style></head><body><p>That page is not here. <a href="/">Open the card</a>.</p></body></html>\n`,
  );

  const report = {
    hero: heroFallback,
    portfolio: PORTFOLIO.length,
    vcardBytes: Buffer.byteLength(vcard),
    ogBytes: og.length,
  };
  await writeFile(path.join(root, "build-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log("Built card/dist", report);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

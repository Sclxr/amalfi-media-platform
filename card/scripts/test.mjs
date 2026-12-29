import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = process.env.CARD_ARTIFACTS || "/opt/cursor/artifacts";
const base = process.env.CARD_URL || "http://127.0.0.1:4173";

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    try {
      return await import("@playwright/test");
    } catch {
      const { chromium } = require("playwright-core");
      return { chromium };
    }
  }
}

function unfoldVcard(text) {
  return text.replace(/\r\n[ \t]/g, "");
}

async function checkLinks(hrefs) {
  const results = [];
  for (const href of hrefs) {
    if (!href.startsWith("http")) {
      results.push({ href, status: "skipped-non-http" });
      continue;
    }
    try {
      const res = await fetch(href, { redirect: "manual" });
      results.push({ href, status: res.status });
    } catch (error) {
      results.push({ href, status: "error", error: String(error) });
    }
  }
  return results;
}

async function main() {
  await mkdir(artifacts, { recursive: true });
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/local/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const viewports = [
    { name: "iphone", width: 390, height: 844, isMobile: true, hasTouch: true },
    { name: "android", width: 412, height: 915, isMobile: true, hasTouch: true },
    { name: "desktop", width: 1440, height: 900, isMobile: false, hasTouch: false },
  ];

  const report = { viewports: {}, links: [], vcard: {}, share: {}, overflow: {} };

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
      deviceScaleFactor: vp.isMobile ? 2 : 1,
    });
    const page = await context.newPage();
    await page.goto(`${base}/?utm_source=nfc`, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const step = Math.max(240, Math.floor(window.innerHeight * 0.8));
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        overflow: doc.scrollWidth > doc.clientWidth + 1,
        source: doc.getAttribute("data-source"),
      };
    });
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")].map((a) => ({
        text: (a.textContent || "").trim().replace(/\s+/g, " "),
        href: a.getAttribute("href"),
      })),
    );
    const header = await page.evaluate(() => {
      const mark = document.querySelector(".mark");
      const img = document.querySelector(".mark img");
      const word = document.querySelector(".mark span");
      const hero = document.querySelector(".hero");
      if (!mark || !img || !word || !hero) return { ok: false, reason: "missing header nodes" };
      const imgBox = img.getBoundingClientRect();
      const wordBox = word.getBoundingClientRect();
      const heroBox = hero.getBoundingClientRect();
      const style = getComputedStyle(img);
      return {
        ok:
          style.position === "static" &&
          imgBox.width >= 28 &&
          imgBox.height >= 28 &&
          imgBox.left >= heroBox.left + 16 &&
          imgBox.top >= heroBox.top + 16 &&
          wordBox.left >= imgBox.right + 6 &&
          Math.abs(imgBox.top + imgBox.height / 2 - (wordBox.top + wordBox.height / 2)) < 8,
        position: style.position,
        img: { left: imgBox.left, top: imgBox.top, width: imgBox.width, height: imgBox.height, right: imgBox.right },
        word: { left: wordBox.left, top: wordBox.top },
        hero: { left: heroBox.left, top: heroBox.top },
      };
    });
    const shotPath = path.join(artifacts, `card_${vp.name}_full_v4.png`);
    await page.screenshot({ path: shotPath, fullPage: true });
    report.viewports[vp.name] = { overflow, hrefs, header, screenshot: shotPath };
    report.overflow[vp.name] = overflow;
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${base}/`, { waitUntil: "networkidle" });

  const expected = {
    save: "/eathen-stroupe.vcf",
    call: "tel:+13212466018",
    text: "sms:+13212466018",
    email: "mailto:eathen@amalfimedia.xyz",
    book: "https://amalfimedia.xyz/book/",
    website: "https://amalfimedia.xyz/",
    portfolio: "https://amalfimedia.xyz/portfolio/",
    instagram: "https://www.instagram.com/amalfi.photography/",
  };
  const actual = {
    save: await page.locator("#save-contact").getAttribute("href"),
    call: await page.locator('a[href^="tel:"]').first().getAttribute("href"),
    text: await page.locator('a[href^="sms:"]').getAttribute("href"),
    email: await page.locator('a[href^="mailto:"]').first().getAttribute("href"),
    book: await page.getByRole("link", { name: "Book a Shoot" }).getAttribute("href"),
    website: await page.getByRole("link", { name: /Website/ }).getAttribute("href"),
    portfolio: await page.getByRole("link", { name: /Portfolio/ }).getAttribute("href"),
    instagram: await page.getByRole("link", { name: "Instagram @amalfi.photography" }).getAttribute("href"),
  };
  const instagramLink = page.getByRole("link", { name: "Instagram @amalfi.photography" });
  report.instagram = {
    href: await instagramLink.getAttribute("href"),
    target: await instagramLink.getAttribute("target"),
    rel: await instagramLink.getAttribute("rel"),
    text: (await instagramLink.innerText()).replace(/\s+/g, " ").trim(),
    height: await instagramLink.evaluate((el) => el.getBoundingClientRect().height),
  };
  report.hrefs = { expected, actual, match: JSON.stringify(expected) === JSON.stringify(actual) };

  const vcfRes = await fetch(`${base}/eathen-stroupe.vcf`);
  const vcfBuf = Buffer.from(await vcfRes.arrayBuffer());
  const vcfText = vcfBuf.toString("utf8");
  const unfolded = unfoldVcard(vcfText);
  const adrLine = unfolded.split("\r\n").find((line) => line.startsWith("ADR"));
  const adrValue = adrLine ? adrLine.slice(adrLine.indexOf(":") + 1) : "";
  const adrParts = adrValue.split(";");
  const foldedLines = vcfText.split("\r\n").filter((line, index, all) => index < all.length - 1 || line !== "");
  const folding = {
    maxOctets: Math.max(...foldedLines.map((line) => Buffer.byteLength(line, "utf8"))),
    continuationOk: foldedLines.every((line, index) => {
      if (index === 0) return !line.startsWith(" ");
      if (!line.startsWith(" ")) return true;
      return line.startsWith(" ") && !line.startsWith("  ") && Buffer.byteLength(line, "utf8") <= 75;
    }),
    firstLinesOk: foldedLines.every((line) => line.startsWith(" ") || Buffer.byteLength(line, "utf8") <= 75),
  };
  report.vcard = {
    status: vcfRes.status,
    contentType: vcfRes.headers.get("content-type"),
    disposition: vcfRes.headers.get("content-disposition"),
    crlfOnly: !vcfText.replace(/\r\n/g, "").includes("\n"),
    begin: unfolded.startsWith("BEGIN:VCARD"),
    version: unfolded.includes("VERSION:3.0"),
    adr: {
      line: adrLine,
      count: adrParts.length,
      poBox: adrParts[0],
      ext: adrParts[1],
      street: adrParts[2],
      locality: adrParts[3],
      region: adrParts[4],
      postal: adrParts[5],
      country: adrParts[6],
    },
    folding,
    fields: {
      fn: unfolded.includes("FN:Eathen Stroupe"),
      org: unfolded.includes("ORG:Amalfi Media"),
      title: unfolded.includes("TITLE:Founder & Photographer"),
      tel: unfolded.includes("TEL;TYPE=CELL,VOICE:+13212466018"),
      email: unfolded.includes("EMAIL;TYPE=INTERNET:eathen@amalfimedia.xyz"),
      url: unfolded.includes("URL:https://amalfimedia.xyz"),
      instagram: unfolded.includes("URL;TYPE=Instagram:https://www.instagram.com/amalfi.photography/"),
      socialProfile: unfolded.includes("X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/amalfi.photography/"),
      adr:
        adrLine === "ADR;TYPE=WORK:;;;Orlando;Florida;;United States" &&
        adrParts.length === 7 &&
        adrParts[0] === "" &&
        adrParts[1] === "" &&
        adrParts[2] === "" &&
        adrParts[3] === "Orlando" &&
        adrParts[4] === "Florida" &&
        adrParts[5] === "" &&
        adrParts[6] === "United States",
      photo: unfolded.includes("PHOTO;ENCODING=b;TYPE=JPEG:"),
    },
  };

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#save-contact").click();
  const download = await downloadPromise;
  const downloadPath = path.join(artifacts, "Eathen-Stroupe-v4.vcf");
  await download.saveAs(downloadPath);
  report.vcard.download = download.suggestedFilename();

  await page.addInitScript(() => {
    window.__shareCalls = [];
    navigator.share = async (data) => {
      window.__shareCalls.push(data);
    };
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#share-btn").click();
  const nativeShare = await page.evaluate(() => window.__shareCalls);
  const nativeStatus = await page.locator("#share-status").textContent();

  const fallback = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fallbackPage = await fallback.newPage();
  await fallbackPage.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    window.__copied = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copied = value;
        },
      },
    });
  });
  await fallbackPage.goto(`${base}/`, { waitUntil: "networkidle" });
  await fallbackPage.locator("#share-btn").click();
  const copied = await fallbackPage.evaluate(() => window.__copied);
  const copyStatus = await fallbackPage.locator("#share-status").textContent();
  report.share = { nativeShare, nativeStatus, copied, copyStatus };

  const external = [
    "https://amalfimedia.xyz/",
    "https://amalfimedia.xyz/book/",
    "https://amalfimedia.xyz/portfolio/",
    "https://www.instagram.com/amalfi.photography/",
  ];
  report.links = await checkLinks(external);

  const html = await readFile(path.join(root, "dist", "index.html"));
  const hero = await fetch(`${base}/media/${(await page.content()).match(/hero-800\.[a-z0-9]+\.avif/)?.[0] || ""}`);
  report.weight = {
    html: html.length,
    heroAvif: hero.ok ? Number(hero.headers.get("content-length") || 0) : null,
  };

  await writeFile(path.join(artifacts, "card_test_report_v4.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));

  const failures = [];
  for (const [name, data] of Object.entries(report.viewports)) {
    if (data.overflow.overflow) failures.push(`${name} horizontal overflow`);
    if (!data.header?.ok) failures.push(`${name} header mark misaligned`);
  }
  if (!report.hrefs.match) failures.push("href mismatch");
  if (
    report.instagram?.href !== "https://www.instagram.com/amalfi.photography/" ||
    report.instagram?.target !== "_blank" ||
    report.instagram?.rel !== "noopener noreferrer" ||
    !report.instagram?.text.includes("@amalfi.photography") ||
    (report.instagram?.height || 0) < 44
  ) {
    failures.push("instagram link invalid");
  }
  if (!report.vcard.crlfOnly || !report.vcard.begin || !Object.values(report.vcard.fields).every(Boolean)) {
    failures.push("vcard invalid");
  }
  if (report.vcard.adr?.count !== 7) failures.push("ADR does not have 7 components");
  if (!report.vcard.folding?.continuationOk || !report.vcard.folding?.firstLinesOk || report.vcard.folding.maxOctets > 75) {
    failures.push("vcard folding invalid");
  }
  if (!nativeShare?.[0] || nativeShare[0].url !== "https://eathen.amalfimedia.xyz/") failures.push("native share failed");
  if (copied !== "https://eathen.amalfimedia.xyz/" || copyStatus !== "Link copied") failures.push("share fallback failed");
  for (const link of report.links) {
    if (typeof link.status === "number" && (link.status < 200 || link.status >= 400)) {
      failures.push(`link ${link.href} -> ${link.status}`);
    }
  }

  await fallback.close();
  await context.close();
  await browser.close();

  if (failures.length) {
    console.error("FAILURES", failures);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const port = Number(process.env.PORT || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".vcf": "text/vcard; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
    let filePath = path.normalize(path.join(dist, decodeURIComponent(url.pathname)));
    if (!filePath.startsWith(dist)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let info;
    try {
      info = await stat(filePath);
    } catch {
      filePath = path.join(dist, "404.html");
      info = await stat(filePath);
      const body = await readFile(filePath);
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(body);
      return;
    }
    if (info.isDirectory()) filePath = path.join(filePath, "index.html");
    const ext = path.extname(filePath);
    const body = await readFile(filePath);
    const headers = { "Content-Type": TYPES[ext] || "application/octet-stream" };
    if (ext === ".vcf") {
      headers["Content-Disposition"] = 'attachment; filename="Eathen-Stroupe.vcf"';
    }
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end("Server error");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Card preview http://127.0.0.1:${port}`);
});

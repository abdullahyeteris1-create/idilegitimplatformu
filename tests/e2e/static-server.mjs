import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve, sep } from "node:path";

const root = resolve("public");
const allowed = resolve(root, "exercise-visuals", "parca-dedektifi") + sep;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
};

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const path = resolve(root, `.${decodeURIComponent(url.pathname)}`);
  if (!path.startsWith(allowed) || path === allowed) {
    res.writeHead(404).end();
    return;
  }
  try {
    const info = statSync(path);
    if (!info.isFile()) throw new Error("not a file");
    const ext = path.slice(path.lastIndexOf(".")).toLowerCase();
    res.writeHead(200, { "content-type": mime[ext] ?? "application/octet-stream", "cache-control": "public, max-age=3600" });
    createReadStream(path).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
}).listen(3131, "127.0.0.1");

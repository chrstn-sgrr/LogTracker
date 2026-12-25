// Serves the web export for the journey tests: static files, the dynamic route shells, and index.html for everything else.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = process.argv[2]; const port = Number(process.argv[3]);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wav": "audio/wav" };
const dyn = ["workout", "session", "exercise", "folder", "template"];
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const parts = p.split("/").filter(Boolean);
  let file = path.join(root, p);
  if (parts.length === 2 && dyn.includes(parts[0])) file = path.join(root, parts[0], "[id].html");
  else if (fs.existsSync(file) && fs.statSync(file).isFile()) {}
  else if (fs.existsSync(file + ".html")) file = file + ".html";
  else if (fs.existsSync(path.join(file, "index.html"))) file = path.join(file, "index.html");
  else file = path.join(root, "index.html");
  const headers = { "content-type": types[path.extname(file)] || "application/octet-stream" };
  if (p === "/sw.js" || p === "/sw-extra.js") headers["cache-control"] = "no-cache, no-store, must-revalidate";
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log("serving", port));

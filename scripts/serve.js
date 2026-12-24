// Tiny live-reload dev server: node scripts/serve.js [port]
// Serves the project folder and reloads the browser when any file changes.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), PORT = +process.argv[2] || 4321;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const clients = new Set();
const SNIPPET = `<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>`;

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/__reload") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(": hi\n\n");
    clients.add(res);
    return req.on("close", () => clients.delete(res));
  }
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, buf) => {
    if (err) return res.writeHead(404).end("not found");
    const ext = path.extname(file);
    res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(ext === ".html" ? buf.toString().replace("</body>", SNIPPET + "</body>") : buf);
  });
}).listen(PORT, () => console.log(`Wrapped preview → http://localhost:${PORT}`));

let t;
fs.watch(ROOT, { recursive: true }, (_, name) => {
  if (!name || name.startsWith("raw") || name.includes("node_modules")) return;
  clearTimeout(t);
  t = setTimeout(() => { console.log("changed:", name); clients.forEach(c => c.write("data: reload\n\n")); }, 100);
});

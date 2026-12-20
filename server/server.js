// Zero-dependency Node.js REST API + static demo server.
const http = require("http"); const fs = require("fs"); const path = require("path");
const n = require("../lib/notifications");
const PORT = process.env.PORT || 3010;
const sendJson = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
const readBody = (req, cb) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => { try { cb(d ? JSON.parse(d) : {}); } catch { cb(null); } }); };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  if (p === "/" && req.method === "GET") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end(fs.readFileSync(path.join(__dirname, "..", "public", "index.html"))); }
  if (p === "/api/health") return sendJson(res, 200, { status: "ok", sampleDataOnly: true });
  if (p === "/api/meta" && req.method === "GET") return sendJson(res, 200, {
    categories: n.CATEGORIES, priorities: n.PRIORITIES, channels: n.CHANNELS,
    channelLabels: n.CHANNEL_LABELS, frequencies: n.FREQUENCIES, statuses: n.STATUSES,
    sorts: n.SORTS, counts: n.counts(), sampleDataOnly: true });
  if (p === "/api/notifications" && req.method === "GET") {
    const r = n.listNotifications(Object.fromEntries(url.searchParams));
    return sendJson(res, r.ok ? 200 : 422, r);
  }
  if (p === "/api/notifications/read-all" && req.method === "POST")
    return readBody(req, (b) => { const r = n.markAllRead((b && b.category) || "all"); sendJson(res, r.ok ? 200 : 422, r); });
  const read = p.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (read && req.method === "POST")
    return readBody(req, (b) => { const r = n.setRead(decodeURIComponent(read[1]), !b || b.read !== false); sendJson(res, r.ok ? 200 : 404, r); });
  const arch = p.match(/^\/api\/notifications\/([^/]+)\/archive$/);
  if (arch && req.method === "POST")
    return readBody(req, (b) => { const r = n.setArchived(decodeURIComponent(arch[1]), !b || b.archived !== false); sendJson(res, r.ok ? 200 : 404, r); });
  if (p === "/api/preferences" && req.method === "GET") return sendJson(res, 200, { ok: true, preferences: n.getPreferences() });
  if (p === "/api/preferences" && req.method === "PUT")
    return readBody(req, (b) => { if (!b) return sendJson(res, 400, { error: "Invalid JSON." }); const r = n.updatePreferences(b); sendJson(res, r.ok ? 200 : 422, r); });
  if (p === "/api/simulate" && req.method === "POST")
    return readBody(req, (b) => { if (!b) return sendJson(res, 400, { error: "Invalid JSON." }); const r = n.simulate(b); sendJson(res, r.ok ? 200 : 422, r); });
  if (p === "/api/digest" && req.method === "GET") return sendJson(res, 200, n.digestPreview());
  sendJson(res, 404, { error: "Not found." });
});
if (require.main === module) server.listen(PORT, () => console.log(`Notification Center at http://localhost:${PORT}`));
module.exports = server;

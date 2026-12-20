// Utilidades compartidas del panel AUFRED (no es una ruta pública: empieza por "_").
// Variables de entorno en Vercel (Settings → Environment Variables):
//   ADMIN_EMAIL     correo del dueño para entrar al panel
//   ADMIN_PASSWORD  clave del panel (mínimo 10 caracteres)
//   GITHUB_TOKEN    token de GitHub con permiso "Contents: Read and write" solo en este repositorio
//   VERCEL_TOKEN    (recomendado) token de Vercel para que cada cambio se publique al momento
// Opcionales: GITHUB_REPO (por defecto elchivomx14-cloud/Aufred-jewelry), GITHUB_BRANCH (main), SESSION_SECRET
"use strict";
const crypto = require("crypto");

const REPO = process.env.GITHUB_REPO || "elchivomx14-cloud/Aufred-jewelry";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const FILE = "products.json";
const COOKIE = "__Host-aufred_admin";
const HOURS = 12;
const CATS = ["Cadenas", "Dijes", "Aretes", "Pulseras", "Anillos", "Sets", "Relojes"];

function configError() {
  const miss = ["ADMIN_EMAIL", "ADMIN_PASSWORD", "GITHUB_TOKEN"].filter((k) => !process.env[k]);
  if (miss.length) return "Falta configurar en Vercel: " + miss.join(", ");
  if (String(process.env.ADMIN_PASSWORD).length < 10) return "ADMIN_PASSWORD debe tener al menos 10 caracteres";
  return null;
}
function key() {
  return crypto.createHash("sha256").update("aufred-session|" + process.env.ADMIN_PASSWORD + "|" + (process.env.SESSION_SECRET || process.env.GITHUB_TOKEN)).digest();
}
const b64u = (buf) => Buffer.from(buf).toString("base64url");
function sign(data) { return crypto.createHmac("sha256", key()).update(data).digest("base64url"); }
function safeEq(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function makeCookie() {
  const data = b64u(JSON.stringify({ e: String(process.env.ADMIN_EMAIL).toLowerCase(), x: Date.now() + HOURS * 3600e3 }));
  return `${COOKIE}=${data}.${sign(data)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${HOURS * 3600}`;
}
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
function readCookie(req) {
  const raw = String(req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  return raw ? raw.slice(COOKIE.length + 1) : "";
}
function isAuthed(req) {
  if (configError()) return false;
  const v = readCookie(req), i = v.lastIndexOf(".");
  if (i < 1) return false;
  const data = v.slice(0, i), sig = v.slice(i + 1);
  if (!safeEq(sig, sign(data))) return false;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString());
    return p.x > Date.now() && p.e === String(process.env.ADMIN_EMAIL).toLowerCase();
  } catch (e) { return false; }
}
function send(res, code, obj, extra) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (extra) for (const k in extra) res.setHeader(k, extra[k]);
  res.end(JSON.stringify(obj));
}
// Las peticiones que cambian algo deben venir del propio panel (cookie SameSite + cabecera propia)
function sameOriginPost(req) {
  return req.method === "POST" && req.headers["x-aufred"] === "1" && /application\/json/.test(String(req.headers["content-type"] || ""));
}
function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch (e) { return {}; }
}

/* ---------------- validación del catálogo ---------------- */
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const IMG_RE = /^[\w.-]{1,80}\.(jpe?g|png|webp)$/i;
const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
function cleanItem(r) {
  if (!r || typeof r !== "object") return null;
  const id = String(r.id || "");
  const p = Number(r.p);
  if (!ID_RE.test(id) || !CATS.includes(r.c) || !Number.isFinite(p) || p < 0 || p > 1e7) return null;
  const n = str(r.n, 120); if (!n) return null;
  const o = { id, n, c: r.c, p: Math.round(p * 100) / 100, img: IMG_RE.test(String(r.img || "")) ? String(r.img) : "",
    meta: str(r.meta, 160),
    specs: (Array.isArray(r.specs) ? r.specs : []).slice(0, 12).filter((s) => Array.isArray(s) && s.length === 2).map((s) => [str(s[0], 40), str(s[1], 120)]).filter((s) => s[0] && s[1]),
    status: r.status === "draft" ? "draft" : "pub" };
  const en = str(r.en, 120); if (en) o.en = en;
  if (r.cd && r.c === "Cadenas") o.cd = 1;
  return o;
}
function cleanSite(s) {
  const link = str(s && s.cardLink, 500);
  return { cardLink: /^https:\/\/[^\s"'<>]+$/.test(link) ? link : "" };
}
function cleanDb(db) {
  const seen = new Set(), items = [];
  (db && Array.isArray(db.items) ? db.items : []).slice(0, 2000).forEach((r) => { const it = cleanItem(r); if (it && !seen.has(it.id)) { seen.add(it.id); items.push(it); } });
  return { version: 1, site: cleanSite(db && db.site), items };
}

/* ---------------- GitHub ---------------- */
async function gh(path, opts = {}) {
  const r = await fetch("https://api.github.com/repos/" + REPO + path, {
    ...opts,
    headers: { Authorization: "Bearer " + process.env.GITHUB_TOKEN, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "aufred-panel", ...(opts.body ? { "Content-Type": "application/json" } : {}) }
  });
  const txt = await r.text();
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
  if (!r.ok) { const e = new Error("GitHub " + r.status + ": " + ((j && j.message) || txt).slice(0, 200)); e.status = r.status; throw e; }
  return j;
}
async function readDb() {
  const ref = await gh("/git/ref/heads/" + BRANCH);
  const head = ref.object.sha;
  let db = { version: 1, site: { cardLink: "" }, items: [] };
  try {
    const f = await gh("/contents/" + FILE + "?ref=" + head);
    let text;
    if (f.content) text = Buffer.from(f.content, "base64").toString("utf8");
    else { const blob = await gh("/git/blobs/" + f.sha); text = Buffer.from(blob.content, "base64").toString("utf8"); }
    db = cleanDb(JSON.parse(text));
  } catch (e) { if (e.status !== 404) throw e; }
  return { db, head };
}
// Un solo commit con products.json y las fotos nuevas → Vercel publica la web automáticamente.
async function commit(head, db, images, message) {
  const tree = [];
  for (const im of images) {
    const blob = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: im.b64, encoding: "base64" }) });
    tree.push({ path: im.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const json = JSON.stringify(cleanDb(db), null, 1) + "\n";
  const jb = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: Buffer.from(json).toString("base64"), encoding: "base64" }) });
  tree.push({ path: FILE, mode: "100644", type: "blob", sha: jb.sha });
  const base = await gh("/git/commits/" + head);
  const t = await gh("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
  const c = await gh("/git/commits", { method: "POST", body: JSON.stringify({ message: "Panel: " + message, tree: t.sha, parents: [head] }) });
  await gh("/git/refs/heads/" + BRANCH, { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) });
  await deploy(c.sha);
  return c.sha;
}
// Si existe VERCEL_TOKEN, pide a Vercel que publique este commit (por si GitHub no avisa a Vercel).
async function deploy(sha) {
  if (!process.env.VERCEL_TOKEN) return false;
  const [org, repo] = REPO.split("/");
  try {
    const r = await fetch("https://api.vercel.com/v13/deployments?teamId=" + encodeURIComponent(process.env.VERCEL_TEAM_ID || "team_PgqkzcVS1okx3xmaH7YKWJs1"), {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.VERCEL_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "aufred-jewelry", project: process.env.VERCEL_PROJECT_ID || "prj_NtHqphMO4Q74pcWdu3O6ghiFR4pR", target: "production", gitSource: { type: "github", org, repo, ref: BRANCH, sha } })
    });
    if (!r.ok) console.error("Vercel deploy", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) { console.error("Vercel deploy", e && e.message); return false; }
}

module.exports = { configError, makeCookie, clearCookie, isAuthed, safeEq, send, sameOriginPost, body, cleanItem, cleanSite, cleanDb, readDb, commit, ID_RE, CATS };

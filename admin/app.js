(() => {
"use strict";

/* ======================================================================
   1. CONFIGURACIÓN AUFRED
   ====================================================================== */
const CONFIG = {
  brand: "AUFRED Jewelry",
  logo: "/logo-sm.jpg",
  singular: "Producto",
  plural: "Productos",
  categories: ["Cadenas", "Dijes", "Aretes", "Pulseras", "Anillos", "Sets", "Relojes"],
  site: "https://aufredjewelry.com",
  animate: true
};

/* ======================================================================
   utilidades
   ====================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const IMG_RE = /^[\w.-]{1,80}\.(jpe?g|png|webp)$/i;
const money = (p) => (p == null || p === "" ? "" : Number(p).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }));
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "pieza";

const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  out: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
};
const ico = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

/* ======================================================================
   2. API  (conectada a la web: /api en Vercel guarda en GitHub y la web se publica sola)
   ====================================================================== */
async function call(path, data) {
  const opt = data === undefined ? { credentials: "same-origin", cache: "no-store" }
    : { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "X-Aufred": "1" }, body: JSON.stringify(data) };
  let r, j = null;
  try { r = await fetch(path, opt); } catch (e) { throw new Error("Sin conexión. Revisa internet e intenta de nuevo."); }
  try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== "/api/login") { setTimeout(() => showLogin("Tu sesión terminó. Entra de nuevo."), 0); }
  if (!r.ok) throw new Error((j && j.error) || "Error " + r.status);
  return j;
}
const api = {
  async session() { const j = await call("/api/session"); return j; },
  async login(email, pass) { await call("/api/login", { email, pass }); return true; },
  async logout() { try { await call("/api/logout", {}); } catch (e) {} },
  async load() { return await call("/api/catalog"); },
  async save(item, pos, images) { return await call("/api/catalog", { op: "save", item, pos, images }); },
  async remove(id) { return await call("/api/catalog", { op: "remove", id }); },
  async saveSite(site) { return await call("/api/catalog", { op: "site", site }); },
  async replaceAll(db) { return await call("/api/catalog", { op: "replace", db }); }
};

/* ======================================================================
   limpieza de datos
   ====================================================================== */
function cleanItem(r) {
  if (!r || typeof r !== "object" || !ID_RE.test(String(r.id)) || !CONFIG.categories.includes(r.c)) return null;
  const p = Number(r.p);
  return {
    id: String(r.id), n: String(r.n || "").slice(0, 120), en: String(r.en || "").slice(0, 120), c: r.c,
    cd: r.cd ? 1 : 0, p: Number.isFinite(p) ? p : 0, img: IMG_RE.test(String(r.img || "")) ? String(r.img) : "",
    meta: String(r.meta || "").slice(0, 160),
    specs: Array.isArray(r.specs) ? r.specs.filter((s) => Array.isArray(s) && s.length === 2).map((s) => [String(s[0]), String(s[1])]) : [],
    status: r.status === "draft" ? "draft" : "pub"
  };
}
function apply(db) {
  S.items = (db && Array.isArray(db.items) ? db.items : []).map(cleanItem).filter(Boolean);
  S.site = { cardLink: db && db.site && typeof db.site.cardLink === "string" ? db.site.cardLink : "" };
}

/* ======================================================================
   estado y pantallas
   ====================================================================== */
const S = { items: [], site: { cardLink: "" }, tab: "resumen", q: "", f: "all", cat: "", theme: ["system", "light", "dark"].includes(ls.get("aufred_panel_theme")) ? ls.get("aufred_panel_theme") : "dark" };
const root = $("#root"), layer = $("#layer");
const mq = window.matchMedia("(prefers-color-scheme: dark)");
function applyTheme() { document.documentElement.dataset.theme = S.theme === "system" ? (mq.matches ? "dark" : "light") : S.theme; }
mq.addEventListener && mq.addEventListener("change", applyTheme);
if (CONFIG.animate) document.documentElement.classList.add("anim");
applyTheme();

let toastT = 0, toastErrUntil = 0;
function toast(msg, kind) {
  const el = $("#toast"), now = Date.now();
  if (kind !== "err" && now < toastErrUntil) return;
  clearTimeout(toastT);
  el.textContent = msg; el.className = "toast on" + (kind === "err" ? " err" : "");
  const ms = kind === "err" ? 5000 : 2600; if (kind === "err") toastErrUntil = now + ms;
  toastT = setTimeout(() => { el.className = "toast" + (kind === "err" ? " err" : ""); }, ms);
}
let busyEl = null;
function busy(on, text) {
  if (on && !busyEl) { busyEl = document.createElement("div"); busyEl.className = "busy"; busyEl.innerHTML = `<div role="status">${esc(text || "Guardando…")}</div>`; document.body.appendChild(busyEl); }
  if (!on && busyEl) { busyEl.remove(); busyEl = null; }
}
const PUBLISH_NOTE = "La web se actualiza en 1–2 minutos";

const TABS = [
  { id: "resumen", label: "Resumen", ico: "home" },
  { id: "items", label: CONFIG.plural, ico: "grid" },
  { id: "pagos", label: "Pagos", ico: "card" },
  { id: "ajustes", label: "Ajustes", ico: "sliders" }
];
const markHtml = () => `<div class="mark"><img src="${esc(CONFIG.logo)}" alt="AUFRED"></div>`;
const thumb = (it) => `<span class="thumb">${it.img ? `<img src="/${esc(it.img)}" alt="" loading="lazy">` : esc((it.n.trim()[0] || "·").toUpperCase())}</span>`;
const rowHtml = (it) => {
  const pos = S.items.indexOf(it) + 1;
  return `<button class="row" data-a="edit" data-id="${esc(it.id)}">${thumb(it)}<span class="rt"><b>${esc(it.n || "Sin nombre")}</b><small><span class="pos">#${pos}</span> · ${esc([it.c, money(it.p)].filter(Boolean).join(" · "))}</small></span><span class="badge ${it.status === "pub" ? "" : "draft"}">${it.status === "pub" ? "Publicado" : "Borrador"}</span></button>`;
};

function filtered() {
  const q = S.q.trim().toLowerCase();
  return S.items.filter((it) => (S.f === "all" || it.status === S.f) && (!S.cat || it.c === S.cat) && (!q || (it.n + " " + it.en + " " + it.c + " " + it.meta).toLowerCase().includes(q)));
}
function listHtml() {
  const rows = filtered();
  if (!rows.length) return `<div class="card empty">${S.items.length ? "Nada coincide con tu búsqueda." : "Aún no hay productos. Toca + para agregar el primero."}</div>`;
  return `<div class="card list">${rows.map(rowHtml).join("")}</div>`;
}
function viewHtml() {
  if (S.tab === "resumen") {
    const pub = S.items.filter((x) => x.status === "pub"), val = pub.reduce((t, x) => t + x.p, 0);
    const byCat = CONFIG.categories.map((c) => [c, pub.filter((x) => x.c === c).length]);
    return `<header class="head"><div><p class="eyebrow">${esc(CONFIG.brand)}</p><h1>Resumen</h1></div>${markHtml()}</header>
      ${pub.length < 20 ? `<div class="banner warn">Tienes ${pub.length} productos publicados. La verificación de pagos pide un mínimo de 20.</div>` : ""}
      <section class="stats">
        <div class="tile"><small>En la tienda</small><b class="tnum">${pub.length}</b></div>
        <div class="tile"><small>Borradores</small><b class="tnum">${S.items.length - pub.length}</b></div>
        <div class="tile"><small>Total</small><b class="tnum">${S.items.length}</b></div>
        <div class="tile"><small>Valor en tienda</small><b class="tnum" style="font-size:1.6rem">${esc(money(val).replace(/\.00$/, ""))}</b></div>
      </section>
      <section class="sec"><h2>Por categoría</h2><div class="card list cats">${byCat.map(([c, n]) => `<button class="row" data-a="gocat" data-c="${esc(c)}"><span class="rt"><b>${esc(c)}</b><small>${n ? n + (n === 1 ? " pieza publicada" : " piezas publicadas") : "Se muestra «Próximamente»"}</small></span><b class="n tnum">${n}</b></button>`).join("")}</div></section>
      <section class="sec"><a class="btn ghost linkbtn" href="${esc(CONFIG.site)}" target="_blank" rel="noopener">${ico("ext")} Ver la tienda</a></section>`;
  }
  if (S.tab === "items") {
    const chip = (v, t) => `<button class="chip" data-a="filter" data-v="${v}" aria-pressed="${S.f === v}">${t}</button>`;
    return `<header class="head"><div><p class="eyebrow">Catálogo de la web</p><h1>${esc(CONFIG.plural)}</h1></div></header>
      <div class="tools"><div style="position:relative"><span style="position:absolute;left:14px;top:15px;color:var(--muted-fg)">${ico("search")}</span><input id="q" type="search" placeholder="Buscar…" aria-label="Buscar" autocomplete="off" style="padding-left:44px" value="${esc(S.q)}"></div>
      <div class="chips">${chip("all", "Todos")}${chip("pub", "Publicados")}${chip("draft", "Borradores")}</div>
      <select id="fcat" aria-label="Categoría"><option value="">Todas las categorías</option>${CONFIG.categories.map((c) => `<option ${S.cat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
      <p class="note" style="margin:0 0 10px">El número (#) es el orden en que aparecen en la tienda.</p>
      <div id="list">${listHtml()}</div>`;
  }
  if (S.tab === "pagos") {
    return `<header class="head"><div><p class="eyebrow">Checkout de la web</p><h1>Pagos</h1></div></header>
      ${S.site.cardLink ? `<div class="banner">El pago con tarjeta está activo: al finalizar la compra, el cliente va directo a la página de pago.</div>` : `<div class="banner warn">El pago con tarjeta aún no está activo: ahora los pedidos con tarjeta se envían por WhatsApp. Pega aquí tu enlace de pago para activarlo.</div>`}
      <form class="card" data-f="site" novalidate>
        <label class="fld"><span>Enlace de pago con tarjeta (Stripe Payment Link)</span><input name="cardLink" type="url" inputmode="url" maxlength="500" autocomplete="off" placeholder="https://buy.stripe.com/..."></label>
        <p class="hint">Se crea en Stripe → Payment Links, con «Permitir que el cliente elija el importe». Déjalo vacío para volver a recibir los pedidos por WhatsApp.</p>
        <button class="btn primary" type="submit">Guardar</button></form>`;
  }
  return `<header class="head"><div><p class="eyebrow">Preferencias</p><h1>Ajustes</h1></div></header>
    <section class="card"><h2 style="margin-bottom:10px">Tema</h2><div class="seg" role="group" aria-label="Tema">${[["system", "Sistema"], ["light", "Claro"], ["dark", "Oscuro"]].map(([v, t]) => `<button data-a="theme" data-v="${v}" aria-pressed="${S.theme === v}">${t}</button>`).join("")}</div></section>
    <section class="card sec"><h2 style="margin-bottom:10px">Copias de seguridad</h2><div class="stack">
      <button class="btn primary" data-a="exp-all">Descargar copia del catálogo</button>
      <button class="btn ghost" data-a="imp">Restaurar una copia</button>
      <input type="file" id="imp-file" accept="application/json,.json" hidden>
    </div><p class="note">Cada cambio queda guardado en GitHub con su historial, así que siempre se puede volver atrás.</p></section>
    <section class="card sec"><div class="stack"><a class="btn ghost linkbtn" href="${esc(CONFIG.site)}" target="_blank" rel="noopener">${ico("ext")} Ver la tienda</a><button class="btn ghost" data-a="logout">${ico("out")} Cerrar sesión</button></div></section>`;
}
function navHtml() {
  return `<nav class="nav" aria-label="Menú principal">${TABS.map((t) => `<button data-a="tab" data-t="${t.id}" ${S.tab === t.id ? 'aria-current="page"' : ""}>${ico(t.ico)}<span>${esc(t.label)}</span></button>`).join("")}</nav>`;
}
function render() {
  root.innerHTML = `<div class="shell"><main class="view" id="view">${viewHtml()}</main></div>${navHtml()}${S.tab === "items" ? `<button class="fab" data-a="new" aria-label="Agregar producto">${ico("plus")}</button>` : ""}`;
  [...$("#view").children].forEach((el, i) => el.style.setProperty("--n", i));
  const f = $('form[data-f="site"]'); if (f) f.elements.cardLink.value = S.site.cardLink || "";
  window.scrollTo(0, 0);
}

function showLogin(msg) {
  closeSheet(true);
  root.innerHTML = `<div class="login"><div class="lk">${markHtml()}<h1>${esc(CONFIG.brand)}</h1><p class="eyebrow">Panel de administración</p>
    <form class="card" data-f="login" novalidate><label class="fld"><span>Correo</span><input id="lg-u" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email"></label>
    <label class="fld"><span>Clave</span><input id="lg-p" type="password" autocomplete="current-password"></label>
    <div class="err" id="lg-e" role="alert">${esc(msg || "")}</div><button class="btn primary" type="submit">Entrar</button></form></div></div>`;
  $("#lg-u").focus();
}
async function enter() {
  root.innerHTML = `<div class="login"><div class="lk">${markHtml()}<p class="eyebrow">Cargando catálogo…</p></div></div>`;
  try { apply(await api.load()); render(); }
  catch (e) { root.innerHTML = `<div class="login"><div class="lk">${markHtml()}<h1>No se pudo cargar</h1><p class="eyebrow" style="margin:10px 0 18px">${esc(e.message)}</p><button class="btn primary" data-a="retry">Reintentar</button></div></div>`; }
}

/* ======================================================================
   hojas (sheets)
   ====================================================================== */
let cur = null, lastFocus = null;
function openSheet(title, body) {
  closeSheet(true);
  const ov = document.createElement("div"); ov.className = "ov";
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="sh-top"><b>${esc(title)}</b><button class="iconbtn" data-a="close" aria-label="Cerrar">${ico("x")}</button></div><div class="sh-body">${body}</div></div>`;
  lastFocus = document.activeElement; layer.appendChild(ov); cur = ov; document.body.classList.add("noscroll");
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add("on")));
  return ov;
}
function closeSheet(now) {
  if (!cur) return;
  const ov = cur; cur = null; ov.classList.remove("on"); document.body.classList.remove("noscroll");
  if (now) ov.remove(); else setTimeout(() => ov.remove(), 340);
  if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
}
function confirmSheet(title, text, label, fn) {
  const ov = openSheet(title, `<p style="margin-bottom:18px;color:var(--muted-fg)">${esc(text)}</p><div class="stack"><button class="btn danger" data-a="ok">${esc(label)}</button><button class="btn ghost" data-a="close">Cancelar</button></div>`);
  ov.querySelector('[data-a="ok"]').addEventListener("click", () => { closeSheet(); fn(); });
}

/* ---- foto: se guarda completa (sin recortar), solo se reduce el tamaño del archivo ---- */
function loadImg(file) {
  return new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => res({ im, url }); im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("img")); }; im.src = url; });
}
function toJpeg(im, max, q) {
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, w, h);
  return cv.toDataURL("image/jpeg", q);
}

const specsText = (specs) => specs.map((s) => s[0] + ": " + s[1]).join("\n");
function parseSpecs(txt) {
  return String(txt).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ["Detalle", l]; }).filter((s) => s[0] && s[1]).slice(0, 12);
}
function newId(name) {
  const base = slug(name); let id = base, k = 2;
  while (S.items.some((x) => x.id === id)) id = base + "-" + k++;
  return id;
}

function itemSheet(id) {
  const it = id ? S.items.find((x) => x.id === id) : null;
  const n = S.items.length, curPos = it ? S.items.indexOf(it) : -1;
  const posOpts = Array.from({ length: it ? n : n + 1 }, (_, i) => `<option value="${i}">${i + 1}${i === 0 ? " (primero)" : ""}${i === (it ? n - 1 : n) ? " (último)" : ""}</option>`).join("");
  const ov = openSheet(it ? "Editar producto" : "Nuevo producto", `<form data-f="item" novalidate>
    <div class="imgpick"><span class="thumb" id="f-prev"></span><div class="stack"><button type="button" class="btn ghost sm" data-a="pickimg">${ico("img")} ${it && it.img ? "Cambiar foto" : "Foto"}</button></div><input type="file" id="f-file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" hidden></div>
    <p class="hint">La foto se sube completa, sin recortar.</p>
    <label class="fld"><span>Nombre</span><input id="f-n" maxlength="120" autocomplete="off" placeholder="Ej. Cadena Cubana · 60 cm"></label>
    <label class="fld"><span>Nombre en inglés (opcional)</span><input id="f-en" maxlength="120" autocomplete="off" placeholder="Ej. Cuban Chain · 60 cm"></label>
    <div class="two"><label class="fld"><span>Precio (USD)</span><input id="f-p" inputmode="decimal" autocomplete="off" placeholder="0"></label>
    <label class="fld"><span>Categoría</span><select id="f-c"><option value="">Elegir…</option>${CONFIG.categories.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label></div>
    <label class="sw" id="f-cdw"><input type="checkbox" id="f-cd"> Es cadena con dije</label>
    <label class="fld"><span>Línea corta bajo el nombre</span><input id="f-meta" maxlength="160" autocomplete="off" placeholder="Ej. Oro 18k · 10.85 g · 70 cm"></label>
    <label class="fld"><span>Detalles (uno por línea: Nombre: valor)</span><textarea id="f-specs" maxlength="1500" placeholder="Material: Oro 18k&#10;Peso: 10.85 g&#10;Largo: 70 cm" style="height:120px"></textarea></label>
    <label class="fld"><span>Posición en la tienda</span><select id="f-pos">${posOpts}</select></label>
    <label class="sw"><input type="checkbox" id="f-pub"> Publicado en la tienda</label>
    <div class="err" id="f-err" role="alert"></div>
    <div class="stack"><button class="btn primary" type="submit">Guardar y publicar</button>${it ? `<button type="button" class="btn danger" data-a="del" data-id="${esc(it.id)}">Eliminar</button>` : ""}</div>
    <p class="note" style="text-align:center">${PUBLISH_NOTE}.</p></form>`);
  const q = (s) => $(s, ov);
  const st = { id: it ? it.id : "", prev: it && it.img ? "/" + it.img : "", p: "", z: "" };
  q("#f-n").value = it ? it.n : ""; q("#f-en").value = it ? it.en : "";
  q("#f-p").value = it ? it.p : ""; q("#f-c").value = it ? it.c : "";
  q("#f-cd").checked = !!(it && it.cd); q("#f-meta").value = it ? it.meta : ""; q("#f-specs").value = it ? specsText(it.specs) : "";
  q("#f-pos").value = String(it ? curPos : n); q("#f-pub").checked = it ? it.status === "pub" : true;
  const cdv = () => { q("#f-cdw").style.display = q("#f-c").value === "Cadenas" ? "" : "none"; };
  cdv(); q("#f-c").addEventListener("change", cdv);
  const paint = () => { const p = q("#f-prev"); p.innerHTML = st.prev ? `<img src="${esc(st.prev)}" alt="Vista previa">` : esc((q("#f-n").value.trim()[0] || "+").toUpperCase()); };
  paint(); q("#f-n").addEventListener("input", () => { if (!st.prev) paint(); });
  q("#f-file").addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const { im, url } = await loadImg(f);
      st.p = toJpeg(im, 1000, 0.85); st.z = toJpeg(im, 2000, 0.86);
      if (st.z.length > 3.1e6) st.z = toJpeg(im, 1600, 0.8);
      URL.revokeObjectURL(url); st.prev = st.p; paint();
    } catch (err) { toast("No se pudo leer esa imagen. Prueba con JPG o PNG.", "err"); }
  });
  ov._st = st; ov._it = it;
  setTimeout(() => { if (!it) q("#f-n").focus(); }, 60);
}
async function submitItem(form) {
  const ov = cur; if (!ov || !ov._st) return;
  const q = (s) => $(s, ov), st = ov._st, it = ov._it, err = q("#f-err");
  const name = q("#f-n").value.trim(), pr = q("#f-p").value.trim().replace(/[$\s,]/g, ""), cat = q("#f-c").value;
  err.textContent = "";
  if (!name) { err.textContent = "Escribe el nombre."; q("#f-n").focus(); return; }
  if (pr === "" || !Number.isFinite(Number(pr)) || Number(pr) < 0) { err.textContent = "Escribe el precio en números (ej. 1520)."; q("#f-p").focus(); return; }
  if (!CONFIG.categories.includes(cat)) { err.textContent = "Elige la categoría."; q("#f-c").focus(); return; }
  if (!it && !st.p) { err.textContent = "Añade una foto del producto."; return; }
  const id = it ? it.id : newId(name);
  const specs = parseSpecs(q("#f-specs").value);
  let meta = q("#f-meta").value.trim();
  if (!meta && specs.length) meta = specs.map((s) => s[1]).slice(0, 3).join(" · ");
  const images = [];
  let img = it ? it.img : "";
  if (st.p) {
    const v = Date.now().toString(36);
    const fid = (id + "-" + v).slice(0, 64).replace(/-+$/, "");
    // nombre único para que el navegador no muestre la foto vieja
    img = "p-" + fid + ".jpg";
    images.push({ path: img, b64: st.p.split(",")[1] }, { path: "z-" + fid + ".jpg", b64: st.z.split(",")[1] });
  }
  const item = { id, n: name, en: q("#f-en").value.trim(), c: cat, cd: cat === "Cadenas" && q("#f-cd").checked ? 1 : 0, p: Number(pr), img, meta, specs, status: q("#f-pub").checked ? "pub" : "draft" };
  const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; busy(true, "Guardando y publicando…");
  try {
    apply(await api.save(item, Number(q("#f-pos").value), images.map((x) => ({ path: x.path, b64: x.b64 }))));
    closeSheet(); render(); toast((it ? "Cambios guardados" : "Producto agregado") + " · " + PUBLISH_NOTE);
  } catch (e) { btn.disabled = false; err.textContent = e.message; toast("No se pudo guardar", "err"); }
  finally { busy(false); }
}

/* ======================================================================
   exportar / importar
   ====================================================================== */
function download(name, text) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

/* ======================================================================
   eventos
   ====================================================================== */
const ACT = {
  tab(el) { const t = el.dataset.t; if (TABS.some((x) => x.id === t)) { S.tab = t; render(); } },
  gocat(el) { if (CONFIG.categories.includes(el.dataset.c)) { S.cat = el.dataset.c; S.f = "all"; S.tab = "items"; render(); } },
  filter(el) { S.f = el.dataset.v === "pub" || el.dataset.v === "draft" ? el.dataset.v : "all"; document.querySelectorAll('[data-a="filter"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.f))); $("#list").innerHTML = listHtml(); },
  new() { itemSheet(null); },
  edit(el) { if (ID_RE.test(el.dataset.id)) itemSheet(el.dataset.id); },
  close() { closeSheet(); },
  retry() { enter(); },
  pickimg() { $("#f-file", cur).click(); },
  del(el) {
    const it = S.items.find((x) => x.id === el.dataset.id); if (!it) return;
    confirmSheet("¿Eliminar?", "«" + it.n + "» se quitará de la tienda. Si solo quieres ocultarlo un tiempo, desmarca «Publicado».", "Eliminar", async () => {
      busy(true, "Eliminando…");
      try { apply(await api.remove(it.id)); render(); toast("Eliminado · " + PUBLISH_NOTE); }
      catch (e) { toast(e.message || "No se pudo eliminar", "err"); }
      finally { busy(false); }
    });
  },
  theme(el) { const v = el.dataset.v; if (!["system", "light", "dark"].includes(v)) return; S.theme = v; ls.set("aufred_panel_theme", v); applyTheme(); document.querySelectorAll('[data-a="theme"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v))); },
  "exp-all"() { download("aufred-catalogo-" + stamp() + ".json", JSON.stringify({ version: 1, site: S.site, items: S.items }, null, 1)); toast("Copia descargada"); },
  imp() { $("#imp-file").click(); },
  async logout() { await api.logout(); S.tab = "resumen"; showLogin(); }
};
document.addEventListener("click", (e) => {
  if (e.target.classList && e.target.classList.contains("ov")) { closeSheet(); return; }
  const el = e.target.closest("[data-a]"); if (!el || el.disabled) return;
  const fn = ACT[el.dataset.a]; if (fn) fn(el);
});
document.addEventListener("input", (e) => { if (e.target.id === "q") { S.q = e.target.value; $("#list").innerHTML = listHtml(); } });
document.addEventListener("change", async (e) => {
  if (e.target.id === "fcat") { S.cat = CONFIG.categories.includes(e.target.value) ? e.target.value : ""; $("#list").innerHTML = listHtml(); return; }
  if (e.target.id !== "imp-file") return;
  const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
  if (f.size > 5e6) { toast("El archivo es demasiado grande", "err"); return; }
  let data; try { data = JSON.parse(await f.text()); if (!Array.isArray(data.items)) throw 0; } catch (err) { toast("Ese archivo no es una copia válida", "err"); return; }
  const items = data.items.map(cleanItem).filter(Boolean);
  if (!items.length) { toast("La copia no tiene productos válidos", "err"); return; }
  confirmSheet("¿Restaurar copia?", "El catálogo de la web pasará a tener los " + items.length + " productos de la copia.", "Restaurar", async () => {
    busy(true, "Restaurando…");
    try { apply(await api.replaceAll({ site: data.site, items })); render(); toast("Copia restaurada · " + PUBLISH_NOTE); }
    catch (er) { toast(er.message || "No se pudo restaurar", "err"); }
    finally { busy(false); }
  });
});
document.addEventListener("submit", async (e) => {
  const f = e.target.closest("form[data-f]"); if (!f) return; e.preventDefault();
  const kind = f.dataset.f;
  if (kind === "item") return submitItem(f);
  if (kind === "site") {
    const link = f.elements.cardLink.value.trim();
    if (link && !/^https:\/\/[^\s"'<>]+$/.test(link)) { toast("El enlace debe empezar por https://", "err"); return; }
    busy(true);
    try { apply(await api.saveSite({ cardLink: link })); render(); toast("Guardado · " + PUBLISH_NOTE); }
    catch (er) { toast(er.message || "No se pudo guardar", "err"); }
    finally { busy(false); }
    return;
  }
  if (kind === "login") {
    const u = $("#lg-u").value.trim(), p = $("#lg-p").value, err = $("#lg-e"), btn = f.querySelector("button");
    if (!u || !p) { err.textContent = "Escribe tu correo y tu clave."; return; }
    btn.disabled = true; err.textContent = "";
    try { await api.login(u, p); await enter(); return; }
    catch (er) { err.textContent = er.message; }
    btn.disabled = false; $("#lg-p").value = ""; $("#lg-p").focus();
    f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && cur) closeSheet(); });

/* ---- arranque ---- */
(async () => {
  let s = null; try { s = await api.session(); } catch (e) {}
  if (s && s.ok) await enter(); else showLogin(s && s.error ? s.error : "");
})();
})();

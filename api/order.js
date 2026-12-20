"use strict";
// Aviso de pedido por correo. Cuando un cliente finaliza la compra, la web llama aquí
// y se envía un correo a la tienda con el pedido completo.
// Variables de entorno en Vercel (Settings → Environment Variables):
//   RESEND_API_KEY  clave de https://resend.com (gratis hasta 3.000 correos/mes)
//   ORDER_EMAIL     (opcional) a dónde llegan los pedidos. Por defecto: afaufred@gmail.com
//   ORDER_FROM      (opcional) remitente. Por defecto: AUFRED Jewelry <onboarding@resend.dev>
//                   (con el remitente de prueba de Resend solo se puede enviar al correo de tu cuenta de Resend;
//                    para enviar a cualquier correo, verifica tu dominio en Resend y usa p. ej. pedidos@aufredjewelry.com)
const L = require("./_lib");
const hits = new Map();
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cut = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const usd = (n) => Number(n).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const PAY = { card: "Tarjeta (Stripe)", fin: "Financiamiento (Affirm / Afterpay)", zelle: "Zelle o transferencia" };

module.exports = async (req, res) => {
  if (!L.sameOriginPost(req)) return L.send(res, 405, { error: "Método no permitido" });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 600e3);
  if (h.length >= 8) return L.send(res, 429, { error: "Demasiados pedidos seguidos" });
  h.push(now); hits.set(ip, h);

  const b = L.body(req);
  const code = /^AF-\d{6}-[A-Z0-9]{4}$/.test(b.code || "") ? b.code : "AF-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-????";
  const c = { name: cut(b.name, 120), email: cut(b.email, 160), phone: cut(b.phone, 40), addr: cut(b.addr, 240), city: cut(b.city, 120) };
  const pay = PAY[b.pay] ? b.pay : "zelle";
  if (!c.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return L.send(res, 400, { error: "Datos incompletos" });
  const lines = Array.isArray(b.items) ? b.items.slice(0, 40) : [];
  if (!lines.length) return L.send(res, 400, { error: "Carrito vacío" });

  // Precios: se toman del catálogo publicado, no de lo que envía el navegador.
  let cat = null;
  try { const r = await fetch("https://" + req.headers.host + "/products.json", { cache: "no-store" }); if (r.ok) cat = await r.json(); } catch (e) {}
  const find = (id) => cat && Array.isArray(cat.items) ? cat.items.find((x) => x && x.id === id) : null;
  let total = 0, warn = false;
  const rows = lines.map((l) => {
    const q = Math.max(1, Math.min(20, parseInt(l.q, 10) || 1)), it = find(String(l.id || ""));
    const n = it ? it.n : cut(l.n, 140), p = it ? Number(it.p) : Number(l.p) || 0;
    if (!it) warn = true;
    total += p * q; return { q, n, p, meta: it ? it.meta || "" : "" };
  });

  const to = process.env.ORDER_EMAIL || "afaufred@gmail.com";
  const from = process.env.ORDER_FROM || "AUFRED Jewelry <onboarding@resend.dev>";
  const subject = `Nuevo pedido ${code} · ${usd(total)} · ${c.name}`;
  const text = [`Nuevo pedido ${code}`, "", ...rows.map((r) => `• ${r.q} x ${r.n} (${usd(r.p)})`), `Total: ${usd(total)}`, `Pago elegido: ${PAY[pay]}`, "",
    `Nombre: ${c.name}`, `Correo: ${c.email}`, `Teléfono: ${c.phone}`, `Envío: ${c.addr}, ${c.city}`, "",
    pay === "zelle" ? "El cliente enviará el pedido por WhatsApp para recibir los datos de pago." : "El cliente fue a la página de pago de Stripe. Comprueba el cobro en Stripe con la referencia " + code + ".",
    warn ? "\nAviso: alguna pieza no se encontró en el catálogo; revisa el precio." : ""].join("\n");
  const td = 'style="padding:8px 10px;border-bottom:1px solid #e6e1d3"';
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#242824">
<div style="background:#174C3C;color:#E3C27A;padding:18px 22px;font-size:20px;letter-spacing:.08em">AUFRED JEWELRY · NUEVO PEDIDO</div>
<div style="padding:20px 22px;background:#FAFAF7;border:1px solid #e6e1d3">
<p style="margin:0 0 6px;font-size:15px">Pedido <b>${esc(code)}</b></p>
<p style="margin:0 0 16px;font-size:15px">Pago elegido: <b>${esc(PAY[pay])}</b></p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows.map((r) => `<tr><td ${td}>${r.q} ×</td><td ${td}>${esc(r.n)}<br><span style="color:#686B64;font-size:12px">${esc(r.meta)}</span></td><td ${td} align="right">${esc(usd(r.p * r.q))}</td></tr>`).join("")}
<tr><td></td><td style="padding:10px;font-weight:bold">Total</td><td align="right" style="padding:10px;font-weight:bold">${esc(usd(total))}</td></tr></table>
<h3 style="color:#174C3C;margin:22px 0 8px">Cliente</h3>
<p style="margin:0;line-height:1.7;font-size:14px">${esc(c.name)}<br><a href="mailto:${esc(c.email)}">${esc(c.email)}</a><br>${esc(c.phone)}<br>${esc(c.addr)}, ${esc(c.city)}</p>
<p style="margin:18px 0 0;font-size:13px;color:#686B64">${pay === "zelle" ? "El cliente enviará el pedido por WhatsApp para recibir los datos de pago." : "El cliente fue a la página de pago de Stripe. Busca el cobro en Stripe con la referencia <b>" + esc(code) + "</b>."}${warn ? "<br><b>Aviso:</b> alguna pieza no se encontró en el catálogo; revisa el precio." : ""}</p>
</div></div>`;

  if (!process.env.RESEND_API_KEY) { console.log("Pedido (sin RESEND_API_KEY, no se envió correo):\n" + text); return L.send(res, 200, { ok: true, mailed: false }); }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], reply_to: c.email, subject, html, text })
    });
    if (!r.ok) { console.error("Resend", r.status, (await r.text()).slice(0, 300)); console.log(text); return L.send(res, 200, { ok: true, mailed: false }); }
    return L.send(res, 200, { ok: true, mailed: true });
  } catch (e) { console.error("Resend", e && e.message); console.log(text); return L.send(res, 200, { ok: true, mailed: false }); }
};

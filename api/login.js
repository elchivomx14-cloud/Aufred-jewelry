"use strict";
const L = require("./_lib");
module.exports = async (req, res) => {
  if (!L.sameOriginPost(req)) return L.send(res, 405, { error: "Método no permitido" });
  const cfg = L.configError(); if (cfg) return L.send(res, 500, { error: cfg });
  const b = L.body(req);
  const okUser = L.safeEq(String(b.email || "").trim().toLowerCase(), String(process.env.ADMIN_EMAIL).trim().toLowerCase());
  const okPass = L.safeEq(String(b.pass || ""), String(process.env.ADMIN_PASSWORD));
  if (!(okUser && okPass)) { await new Promise((r) => setTimeout(r, 900)); return L.send(res, 401, { error: "Correo o clave incorrectos." }); }
  L.send(res, 200, { ok: true }, { "Set-Cookie": L.makeCookie() });
};

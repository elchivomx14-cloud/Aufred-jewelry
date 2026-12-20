"use strict";
const L = require("./_lib");
module.exports = async (req, res) => {
  if (!L.sameOriginPost(req)) return L.send(res, 405, { error: "Método no permitido" });
  L.send(res, 200, { ok: true }, { "Set-Cookie": L.clearCookie() });
};

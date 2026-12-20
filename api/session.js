"use strict";
const L = require("./_lib");
module.exports = async (req, res) => L.send(res, 200, { ok: L.isAuthed(req), error: L.configError() || undefined });

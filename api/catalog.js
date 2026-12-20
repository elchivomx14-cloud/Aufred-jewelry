"use strict";
const L = require("./_lib");
const IMG_PATH = /^[pz]-[a-z0-9][a-z0-9-]{0,63}\.jpg$/;
function images(list) {
  const out = [];
  for (const im of Array.isArray(list) ? list.slice(0, 2) : []) {
    const path = String(im && im.path || ""), b64 = String(im && im.b64 || "");
    if (!IMG_PATH.test(path) || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 3.2e6) throw Object.assign(new Error("Foto no válida"), { status: 400 });
    out.push({ path, b64 });
  }
  return out;
}
module.exports = async (req, res) => {
  if (!L.isAuthed(req)) return L.send(res, 401, { error: "Sesión cerrada. Vuelve a entrar." });
  try {
    if (req.method === "GET") { const { db } = await L.readDb(); return L.send(res, 200, db); }
    if (!L.sameOriginPost(req)) return L.send(res, 405, { error: "Método no permitido" });
    const b = L.body(req);
    for (let attempt = 0; attempt < 2; attempt++) {
      const { db, head } = await L.readDb();
      let imgs = [], msg = "";
      if (b.op === "save") {
        const it = L.cleanItem(b.item); if (!it) return L.send(res, 400, { error: "Revisa nombre, categoría y precio." });
        imgs = images(b.images);
        if (imgs.some((x) => !x.path.slice(2, -4).startsWith(it.id))) return L.send(res, 400, { error: "Foto no válida" });
        const i = db.items.findIndex((x) => x.id === it.id);
        if (i >= 0) db.items.splice(i, 1);
        let pos = Number.isInteger(b.pos) ? b.pos : (i >= 0 ? i : db.items.length);
        pos = Math.max(0, Math.min(db.items.length, pos));
        db.items.splice(pos, 0, it);
        msg = (i >= 0 ? "editar " : "agregar ") + it.n;
      } else if (b.op === "remove") {
        const id = String(b.id || ""); if (!L.ID_RE.test(id)) return L.send(res, 400, { error: "Id no válido" });
        const it = db.items.find((x) => x.id === id); if (!it) return L.send(res, 404, { error: "Ese producto ya no existe." });
        db.items = db.items.filter((x) => x.id !== id); msg = "eliminar " + it.n;
      } else if (b.op === "site") {
        db.site = L.cleanSite(b.site); msg = "ajustes de pago";
      } else if (b.op === "replace") {
        const nd = L.cleanDb(b.db); db.items = nd.items; db.site = nd.site; msg = "importar copia (" + nd.items.length + " productos)";
      } else return L.send(res, 400, { error: "Acción desconocida" });
      try {
        await L.commit(head, db, imgs, msg);
        return L.send(res, 200, L.cleanDb(db));
      } catch (e) { if (attempt === 0 && e.status === 422) continue; throw e; }
    }
  } catch (e) {
    const code = e.status === 400 ? 400 : 502;
    console.error(e && e.message);
    return L.send(res, code, { error: code === 400 ? e.message : "No se pudo conectar con GitHub. Revisa GITHUB_TOKEN." });
  }
};

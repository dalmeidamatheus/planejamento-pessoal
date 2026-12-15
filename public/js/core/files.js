"use strict";
/* Anexos (imagens, vídeos, PDFs, qualquer arquivo) usados em notas e tarefas.
   - Os bytes ficam no IndexedDB do navegador (rápido e offline).
   - Com Supabase configurado, uma cópia vai para o bucket privado "attachments"
     (caminho <user_id>/<id>), então o arquivo aparece em todos os aparelhos.
   - No JSON de dados (S) guardamos só os metadados: { id, name, type, size }. */
const Files = (() => {
  const MAX = 50 * 1024 * 1024;
  const urls = new Map();
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, no) => {
    try {
      const r = indexedDB.open("norte-files", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("f", { keyPath: "id" });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    } catch (e) { no(e); }
  }));
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction("f", mode), s = t.objectStore("f"), q = fn(s);
      t.oncomplete = () => ok(q && q.result);
      t.onerror = () => no(t.error);
    });
  };
  const idbGet = (id) => tx("readonly", (s) => s.get(id)).catch(() => null);
  const idbPut = (rec) => tx("readwrite", (s) => s.put(rec)).catch(() => null);
  const idbDel = (id) => tx("readwrite", (s) => s.delete(id)).catch(() => null);
  const path = (id) => (typeof user !== "undefined" && user ? user.id : "anon") + "/" + id;
  const cloudOn = () => typeof sb !== "undefined" && sb && typeof user !== "undefined" && user;

  async function put(file) {
    if (file.size > MAX) throw new Error("Arquivo maior que 50 MB");
    const id = uid() + uid();
    const meta = { id, name: file.name || "arquivo", type: file.type || "application/octet-stream", size: file.size };
    await idbPut({ ...meta, blob: file });
    if (cloudOn()) sb.storage.from("attachments").upload(path(id), file, { contentType: meta.type, upsert: true }).then(({ error }) => {
      if (error) console.warn("Upload do anexo falhou (fica só neste aparelho):", error.message);
    }).catch(() => {});
    return meta;
  }
  async function blob(id) {
    const rec = await idbGet(id);
    if (rec && rec.blob) return rec.blob;
    if (!cloudOn()) return null;
    try {
      const { data, error } = await sb.storage.from("attachments").download(path(id));
      if (error || !data) return null;
      idbPut({ id, name: "", type: data.type, size: data.size, blob: data });
      return data;
    } catch { return null; }
  }
  async function url(id) {
    if (urls.has(id)) return urls.get(id);
    const b = await blob(id);
    if (!b) return "";
    const u = URL.createObjectURL(b);
    urls.set(id, u);
    return u;
  }
  async function remove(id) {
    if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
    await idbDel(id);
    if (cloudOn()) sb.storage.from("attachments").remove([path(id)]).catch(() => {});
  }
  /** Preenche src dos elementos [data-fid] (img/video/audio) dentro de root. */
  async function resolve(root) {
    const els = [...(root || document).querySelectorAll("[data-fid]")];
    await Promise.all(els.map(async (el) => {
      if (el.tagName === "A" || el.dataset.fidDone === el.dataset.fid) return;
      const u = await url(el.dataset.fid);
      if (u) { el.src = u; el.dataset.fidDone = el.dataset.fid; }
      else if (!el.dataset.missing) { el.dataset.missing = "1"; el.title = "Arquivo indisponível neste aparelho"; el.classList.add("fmissing"); }
    }));
  }
  /* Visualizador interno: imagem, vídeo, áudio e PDF abrem aqui, dentro da plataforma (sem baixar nem abrir outra aba).
     Outros tipos de arquivo são baixados. group = lista de imagens para passar com as setas. */
  let viewer = null;
  const closeViewer = () => { if (viewer) { viewer.remove(); viewer = null; document.removeEventListener("keydown", viewKey, true); } };
  function viewKey(e) {
    if (!viewer) return;
    if (e.key === "Escape") { e.stopPropagation(); closeViewer(); }
    else if (e.key === "ArrowRight" && viewer._go) viewer._go(1);
    else if (e.key === "ArrowLeft" && viewer._go) viewer._go(-1);
  }
  function download(u, name) {
    const a = document.createElement("a");
    a.href = u; a.download = name || "arquivo"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function open(id, name, group) {
    const list = (group && group.length ? group : [{ id, name }]);
    let i = Math.max(0, list.findIndex((x) => x.id === id));
    closeViewer();
    const v = document.createElement("div");
    v.className = "fview";
    v.innerHTML = '<div class="fv-bar"><b class="fv-name"></b><span class="fv-n"></span><span class="grow"></span><button type="button" class="fv-b" data-a="dl" title="Baixar">' + ic("clip", 16) + ' Baixar</button><button type="button" class="fv-b" data-a="x" title="Fechar (Esc)" aria-label="Fechar">' + ic("x", 18) + '</button></div><div class="fv-stage"><button type="button" class="fv-nav fv-prev" data-a="prev" aria-label="Anterior">' + ic("left", 22) + '</button><div class="fv-body"></div><button type="button" class="fv-nav fv-next" data-a="next" aria-label="Próxima">' + ic("right", 22) + '</button></div>';
    document.body.appendChild(v);
    viewer = v;
    document.addEventListener("keydown", viewKey, true);
    let cur = null;
    const show = async () => {
      const it = list[i], body = v.querySelector(".fv-body");
      v.querySelector(".fv-name").textContent = it.name || "";
      v.querySelector(".fv-n").textContent = list.length > 1 ? (i + 1) + " / " + list.length : "";
      v.classList.toggle("multi", list.length > 1);
      body.innerHTML = '<div class="fv-load">Abrindo…</div>';
      const blob = await Files.blob(it.id), u = blob ? await url(it.id) : "";
      if (v !== viewer) return;
      if (!u) { body.innerHTML = '<div class="fv-load">Arquivo indisponível neste aparelho</div>'; cur = null; return; }
      const t = (blob.type || "").toLowerCase();
      cur = { u, name: it.name };
      if (t.startsWith("image/")) body.innerHTML = '<img class="fv-img" alt="">';
      else if (t.startsWith("video/")) body.innerHTML = '<video class="fv-vid" controls playsinline></video>';
      else if (t.startsWith("audio/")) body.innerHTML = '<audio controls></audio>';
      else if (t === "application/pdf") body.innerHTML = '<iframe class="fv-pdf" title="PDF"></iframe>';
      else { closeViewer(); download(u, it.name); toast("Este tipo de arquivo não tem visualização: baixando."); return; }
      const el = body.firstElementChild;
      el.src = u;
      if (el.tagName === "IMG") el.addEventListener("click", () => el.classList.toggle("zoom"));
    };
    v._go = (d) => { if (list.length > 1) { i = (i + d + list.length) % list.length; show(); } };
    v.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]"), a = b && b.dataset.a;
      if (a === "x" || e.target === v || e.target.classList.contains("fv-stage") || e.target.classList.contains("fv-body")) closeViewer();
      else if (a === "prev") v._go(-1);
      else if (a === "next") v._go(1);
      else if (a === "dl" && cur) download(cur.u, cur.name);
    });
    await show();
  }
  const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  const icon = (t = "") => ic(t.startsWith("image/") ? "image" : t.startsWith("video/") ? "video" : t.startsWith("audio/") ? "music" : "file", 18);
  return { put, url, blob, remove, resolve, open, close: closeViewer, size, icon, MAX };
})();

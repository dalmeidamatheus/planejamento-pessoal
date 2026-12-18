"use strict";
/* Estudos: telas compartilhadas por desktop (modal) e celular (sheet). Registra o tipo "study" no hub Rotina.
   Lista de projetos -> página do projeto com abas: Visão geral · Edital/Ementa · Cronograma · Arquivos. */
const SU = (() => {
  ui.study = Object.assign({ hid: null, pid: null, tab: "over", q: "", open: {}, timer: null }, ui.study);
  if (!I.up) I.up = '<path d="m6 15 6-6 6 6"/>';
  if (!I.down) I.down = '<path d="m6 9 6 6 6-6"/>';
  const U = () => ui.study, isM = () => typeof MV !== "undefined";
  const cur = () => { const h = Routine.get(U().hid); if (!h) return {}; Study.ST(h); return { h, p: U().pid ? Study.proj(h, U().pid) : null }; };
  const WDORD = [1, 2, 3, 4, 5, 6, 0];
  const ask = (msg, label, fn, title) => (isM() ? mConfirm(msg, label, fn, { title }) : confirmAsk(msg, fn, { yes: label, title }));
  /** Janela de formulário: modal no desktop, sheet no celular. o: { label, del:"acaoExcluir" } */
  function win(title, name, body, o = {}) {
    if (isM()) return formSheet(title, name, body, { label: o.label, del: o.del });
    modal(`<form data-form="${name}"><h2>${esc(title)}</h2>${body}<div class="foot">${o.del ? `<button type="button" class="btn danger" data-act="${o.del}">${ic("trash")}Excluir</button>` : ""}<span class="grow"></span><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn primary">${esc(o.label || "Salvar")}</button></div></form>`);
  }
  const bar = (pct) => `<div class="st-bar"><i style="width:${pct}%"></i></div>`;
  const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${String(sel) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("");
  const kindPill = (p) => `<span class="pill">${esc(Study.KINDS[p.kind] || "Outro")}</span>`;

  /* ================= lista de projetos ================= */
  function list(h) {
    const L = Study.projects(h);
    if (!L.length) return `<div class="st"><div class="card st-empty">${ic("book", 34)}<h2>Estudos</h2><p class="muted">Crie um projeto para cada concurso, prova ou curso. Em cada um você guarda o edital ou a ementa, monta o cronograma da semana e acompanha o que já estudou.</p><button class="btn primary" data-act="stNewProj">${ic("plus")}Novo projeto</button></div></div>`;
    return `<div class="st"><div class="st-head"><h2>Projetos de estudo</h2><span class="grow"></span><button class="btn primary" data-act="stNewProj">${ic("plus")}Novo projeto</button></div>
    <div class="st-grid">${L.map((p) => {
      const s = Study.stats(p), nb = Study.nextBlock(p), cd = Study.countdown(p);
      return `<div class="card st-card" data-act="stOpen" data-p="${p.id}"><div class="row">${kindPill(p)}<span class="grow"></span>${cd ? `<span class="muted sm">${esc(cd)}</span>` : ""}</div><h3>${esc(p.name)}</h3>
       ${s.n ? `${bar(s.pct)}<div class="sm muted">${s.pct}% do conteúdo · ${s.d}/${s.n} tópicos</div>` : `<div class="sm muted">Sem edital ou ementa ainda</div>`}
       ${nb ? `<div class="sm">${ic("clock", 13)} ${nb.days === 0 ? "Hoje" : nb.days === 1 ? "Amanhã" : DSEM[Study.wdOf(nb.date)]} ${nb.block.start} · ${esc(Study.subjectName(p, nb.block))}</div>` : ""}</div>`;
    }).join("")}</div></div>`;
  }

  /* ================= página do projeto ================= */
  const TABS = [["over", "Visão geral"], ["syl", "Edital"], ["sch", "Cronograma"], ["files", "Arquivos"]];
  function projectPage(h, p) {
    const cd = Study.countdown(p), t = U().tab;
    return `<div class="st"><div class="st-top"><button class="icon-btn" data-act="stBack" aria-label="Voltar para os projetos">${ic("left")}</button><div class="grow"><h2>${esc(p.name)}</h2><div class="row sm muted" style="gap:8px">${kindPill(p)}${p.date ? `<span>${fmtDay(p.date)}/${p.date.slice(2, 4)}${cd ? " · " + esc(cd) : ""}</span>` : ""}</div></div><button class="icon-btn" data-act="stEditProj" aria-label="Editar projeto">${ic("edit")}</button></div>
    <div class="seg st-tabs">${TABS.map(([k, n]) => `<button class="${t === k ? "on" : ""}" data-act="stTab" data-t="${k}">${n}</button>`).join("")}</div>
    <div class="st-body">${t === "syl" ? syl(h, p) : t === "sch" ? sch(h, p) : t === "files" ? files(h, p) : over(h, p)}</div></div>`;
  }

  /* ----- visão geral ----- */
  function over(h, p) {
    const s = Study.stats(p), date = todayStr(), blocks = Study.blocksOn(p, date), wk = Study.week(p), today = Study.dayMin(p, date), dl = Study.daysLeft(p), run = U().timer && U().timer.pid === p.id;
    const mx = Math.max(60, ...wk.days.map((d) => d.min));
    const pend = [];
    p.subjects.forEach((sb) => sb.topics.forEach((tp) => { if (!tp.done && pend.length < 6) pend.push({ sb, tp }); }));
    return `<div class="st-tiles"><div class="card st-tile"><span>Conteúdo</span><b>${s.n ? s.pct + "%" : "—"}</b><small>${s.n ? s.d + " de " + s.n + " tópicos" : "sem edital"}</small></div>
     <div class="card st-tile"><span>Prova</span><b>${dl === null ? "—" : dl >= 0 ? dl : "ok"}</b><small>${dl === null ? "sem data" : dl > 1 ? "dias restantes" : dl >= 0 ? Study.countdown(p) : Study.countdown(p)}</small></div>
     <div class="card st-tile"><span>Na semana</span><b>${Study.fmtMin(wk.total)}</b><small>últimos 7 dias</small></div>
     <div class="card st-tile"><span>Hoje</span><b>${Study.fmtMin(today)}</b><small>${blocks.length ? blocks.filter((b) => b.done).length + "/" + blocks.length + " blocos" : "sem blocos"}</small></div></div>
    <div class="st-cols"><div class="card"><div class="hd"><h2>Blocos de hoje</h2><button class="btn sm ghost" data-act="stTab" data-t="sch">Cronograma</button></div>
      ${blocks.length ? blocks.map((b) => `<div class="st-blkrow ${b.done ? "done" : ""}"><button class="st-chk ${b.done ? "on" : ""}" data-act="stBlock" data-h="${h.id}" data-p="${p.id}" data-b="${b.id}" data-d="${date}" aria-label="${b.done ? "Desmarcar" : "Concluir"} bloco">${b.done ? ic("check", 14) : ""}</button><div class="grow"><b>${esc(Study.subjectName(p, b))}</b><div class="sm muted">${b.start}–${Study.endOf(b)} · ${Study.fmtMin(b.min)}</div></div></div>`).join("") : `<div class="empty sm">Nenhum bloco planejado para hoje.</div>`}</div>
     <div class="card"><div class="hd"><h2>Registrar tempo</h2><span class="muted sm">hoje: ${Study.fmtMin(today)}</span></div>
      <div class="row st-quick">${[15, 30, 60].map((m) => `<button class="btn" data-act="stAdd" data-m="${m}">+${m} min</button>`).join("")}<button class="btn ghost" data-act="stAdd" data-m="-15" title="Tirar 15 minutos">−15</button></div>
      <div class="st-timer"><b id="stTimer">${run ? "" : "00:00"}</b><span class="grow"></span><button class="btn ${run ? "danger" : "primary"}" data-act="stTimer">${ic(run ? "stop" : "clock", 15)} ${run ? "Parar e salvar" : "Iniciar cronômetro"}</button></div></div></div>
    <div class="st-cols"><div class="card"><div class="hd"><h2>Últimos 7 dias</h2><b>${Study.fmtMin(wk.total)}</b></div><div class="st-week">${wk.days.map((d) => `<div class="dw" title="${fmtDay(d.d)}: ${Study.fmtMin(d.min)}"><i style="height:${d.min ? Math.max(8, Math.round((d.min / mx) * 100)) : 4}%" class="${d.min ? "ok" : ""}"></i><small>${DSEM[Study.wdOf(d.d)][0]}</small></div>`).join("")}</div></div>
     <div class="card"><div class="hd"><h2>Próximos tópicos</h2><button class="btn sm ghost" data-act="stTab" data-t="syl">Edital</button></div>${pend.length ? pend.map(({ sb, tp }) => `<div class="st-t"><button class="st-chk" data-act="stTopic" data-s="${sb.id}" data-t="${tp.id}" aria-label="Marcar tópico como estudado"></button><span class="st-tx grow">${esc(tp.t)}<small class="muted"> · ${esc(sb.name)}</small></span></div>`).join("") : `<div class="empty sm">${s.n ? "Tudo estudado. Parabéns!" : "Importe o edital para ver os tópicos."}</div>`}</div></div>`;
  }

  /* ----- edital / ementa ----- */
  function sylList(h, p) {
    const q = norm(U().q), out = [];
    p.subjects.forEach((sb, si) => {
      const subHit = q && norm(sb.name).includes(q), tops = sb.topics.filter((t) => !q || subHit || norm(t.t + " " + (t.note || "")).includes(q));
      if (q && !tops.length && !subHit) return;
      const k = Study.stats(p).subs[si], open = q ? true : U().open[sb.id] === undefined ? p.subjects.length <= 4 : U().open[sb.id];
      out.push(`<div class="card st-sub"><div class="st-sh" data-act="stToggle" data-s="${sb.id}"><span class="st-chev ${open ? "open" : ""}">${ic("right", 16)}</span><div class="grow"><b>${esc(sb.name)}</b>${bar(k.pct)}</div><span class="muted sm">${k.d}/${k.n}</span><button class="icon-btn" data-act="stSubEdit" data-s="${sb.id}" aria-label="Editar matéria">${ic("edit", 15)}</button></div>
       ${open ? `<div class="st-topics">${tops.map((t) => `<div class="st-t ${t.done ? "done" : ""}"><button class="st-chk ${t.done ? "on" : ""}" data-act="stTopic" data-s="${sb.id}" data-t="${t.id}" aria-label="${t.done ? "Desmarcar" : "Marcar"} tópico">${t.done ? ic("check", 14) : ""}</button><span class="st-tx grow" data-act="stTopicEdit" data-s="${sb.id}" data-t="${t.id}">${esc(t.t)}${t.note ? ` <span class="muted">${ic("quote", 12)}</span>` : ""}</span><button class="icon-btn st-ed" data-act="stTopicEdit" data-s="${sb.id}" data-t="${t.id}" aria-label="Editar tópico">${ic("edit", 14)}</button></div>`).join("")}
        <form data-form="stTopicAdd" data-s="${sb.id}" class="st-add"><input type="text" name="t" placeholder="+ Adicionar tópico (Enter)" autocomplete="off"></form></div>` : ""}</div>`);
    });
    return out.join("") || `<div class="empty">${q ? "Nada encontrado." : ""}</div>`;
  }
  function syl(h, p) {
    const s = Study.stats(p);
    if (!p.subjects.length) return `<div class="card st-empty">${ic("book", 34)}<h2>Edital ou ementa</h2><p class="muted">Cole o texto do edital/ementa ou envie o PDF (ou uma foto). Eu separo as matérias e os tópicos para você ir marcando o que já estudou.</p><div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="stImport">Importar edital ou ementa</button><button class="btn" data-act="stSubNew">${ic("plus")}Criar matéria manualmente</button></div></div>`;
    return `<div class="st-tools"><input type="search" class="grow" placeholder="Buscar matéria ou tópico…" value="${esc(U().q)}" data-in="stQ"><button class="btn" data-act="stImport">Importar</button><button class="btn" data-act="stSubNew">${ic("plus")}Matéria</button><button class="icon-btn" data-act="stExpand" data-v="1" title="Expandir tudo" aria-label="Expandir tudo">${ic("down")}</button><button class="icon-btn" data-act="stExpand" data-v="0" title="Recolher tudo" aria-label="Recolher tudo">${ic("up")}</button></div>
     <div class="st-total"><b>${s.pct}%</b> do conteúdo · ${s.d} de ${s.n} tópicos ${bar(s.pct)}</div><div id="stSyl">${sylList(h, p)}</div>`;
  }

  /* ----- cronograma ----- */
  function sch(h, p) {
    const tot = p.schedule.reduce((a, b) => a + (+b.min || 0), 0);
    return `<div class="st-tools"><span class="muted sm grow">${p.schedule.length ? p.schedule.length + " blocos · " + Study.fmtMin(tot) + " por semana" : "Monte a sua semana de estudos."}</span><button class="btn" data-act="stGen">${ic("sparkle", 15)} Gerar cronograma sugerido</button><button class="btn primary" data-act="stBlkNew">${ic("plus")}Bloco</button></div>
     <div class="st-weekgrid">${WDORD.map((w) => { const L = p.schedule.filter((b) => b.wd === w).sort((a, b) => Study.hm2min(a.start) - Study.hm2min(b.start)); return `<div class="card st-day ${w === Study.wdOf(todayStr()) ? "today" : ""}"><div class="st-dh"><b>${DSEM[w]}</b><button class="icon-btn" data-act="stBlkNew" data-wd="${w}" aria-label="Adicionar bloco em ${DSEML[w]}">${ic("plus", 14)}</button></div>${L.length ? L.map((b) => `<button class="st-blk" data-act="stBlkEdit" data-b="${b.id}"><b>${b.start}–${Study.endOf(b)}</b><span>${esc(Study.subjectName(p, b))}</span></button>`).join("") : `<div class="muted sm st-none">livre</div>`}</div>`; }).join("")}</div>`;
  }

  /* ----- arquivos ----- */
  function files(h, p) {
    return `<div class="st-tools"><span class="muted sm grow">Editais, ementas, apostilas, cronogramas (PDF, imagens ou qualquer arquivo).</span><label class="btn primary st-up">${ic("clip", 15)} Anexar arquivos<input type="file" multiple hidden data-ch="stFileAdd"></label></div>
     ${p.files.length ? `<div class="card">${p.files.map((f) => `<div class="st-file">${(f.type || "").startsWith("image/") ? `<img class="st-th" data-fid="${f.id}" alt="">` : `<span class="st-ico">${Files.icon(f.type || "")}</span>`}<a href="#" class="grow ell" data-act="stFileOpen" data-fid="${f.id}">${esc(f.name)} <small class="muted">${Files.size(f.size || 0)}</small></a>${/^(application\/pdf|image\/|text\/)/.test(f.type || "") ? `<button class="btn sm" data-act="stFileRead" data-fid="${f.id}" title="Ler o texto deste arquivo e importar como edital">Ler como edital</button>` : ""}<button class="icon-btn" data-act="stFileDel" data-fid="${f.id}" aria-label="Remover arquivo">${ic("trash", 14)}</button></div>`).join("")}</div>` : `<div class="empty">Nenhum arquivo anexado.</div>`}`;
  }

  const page = (h) => { U().hid = h.id; Study.ST(h); const p = U().pid && Study.proj(h, U().pid); if (!p) { U().pid = null; return list(h); } return projectPage(h, p); };

  /* ----- cronômetro ----- */
  let tim = null;
  const clock = (ms) => { const s = Math.floor(ms / 1000); return pad(Math.floor(s / 60)) + ":" + pad(s % 60); };
  function paintTimer() { const el = document.getElementById("stTimer"), t = U().timer; if (!el) return; el.textContent = t ? clock(Date.now() - t.start) : "00:00"; }
  function hydrate() {
    clearInterval(tim);
    if (U().timer) { tim = setInterval(paintTimer, 1000); paintTimer(); }
    if (document.querySelector(".st [data-fid]")) Files.resolve(document.querySelector(".st"));
  }

  /* ================= ações ================= */
  const redo = () => { save(); render(); };
  ACT.stBack = () => { U().pid = null; U().q = ""; render(); };
  ACT.stOpen = (el) => { U().pid = el.dataset.p; U().tab = "over"; U().q = ""; render(); };
  ACT.stTab = (el) => { U().tab = el.dataset.t; render(); };

  /* projeto */
  let edP = null;
  const projForm = (p) => `<label class="field"><span>Nome</span><input type="text" name="name" value="${esc(p ? p.name : "")}" required placeholder="Ex.: Concurso TRF 2027, Prova de Cálculo II"></label>
   <div class="grid2"><label class="field"><span>Tipo</span><select name="kind">${opts(Object.entries(Study.KINDS), p ? p.kind : "concurso")}</select></label><label class="field"><span>Data da prova (opcional)</span><input type="date" name="date" value="${esc(p ? p.date : "")}"></label></div>
   <label class="field"><span>Observações</span><textarea name="notes" rows="3" placeholder="Banca, cargo, professor, links…">${esc(p ? p.notes : "")}</textarea></label>`;
  ACT.stNewProj = () => { edP = null; win("Novo projeto", "stProj", projForm(null), { label: "Criar projeto" }); };
  ACT.stEditProj = () => { const { p } = cur(); if (!p) return; edP = p.id; win("Editar projeto", "stProj", projForm(p), { del: "stDelProj" }); };
  SUBMIT.stProj = (f, fd) => {
    const { h } = cur(), o = { name: fd.get("name").trim(), kind: fd.get("kind"), date: fd.get("date") || "", notes: fd.get("notes") || "" };
    if (!o.name) return;
    if (edP) Object.assign(Study.proj(h, edP), o);
    else { const p = Study.newProject(o); Study.projects(h).push(p); U().pid = p.id; U().tab = "syl"; }
    closeModal(); redo();
  };
  ACT.stDelProj = () => {
    const { h, p } = cur();
    if (!p) return;
    closeModal();
    setTimeout(() => ask("Excluir o projeto “" + p.name + "” com edital, cronograma e histórico? Não dá para desfazer.", "Excluir", () => {
      p.files.forEach((f) => Files.remove(f.id));
      h.study.projects = h.study.projects.filter((x) => x.id !== p.id);
      Object.keys(p.log).forEach((d) => Study.sync(h, d));
      U().pid = null; redo();
    }, "Excluir projeto"), 0);
  };

  /* registro de tempo */
  ACT.stBlock = (el) => {
    const h = Routine.get(el.dataset.h), p = h && Study.proj(h, el.dataset.p), b = p && p.schedule.find((x) => x.id === el.dataset.b);
    if (!b) return;
    Study.toggleBlock(h, p, b, el.dataset.d || todayStr());
    redo();
  };
  ACT.stAdd = (el) => { const { h, p } = cur(); if (!p) return; Study.addMinutes(h, p, todayStr(), +el.dataset.m); redo(); if (+el.dataset.m > 0) toast("+" + el.dataset.m + " min registrados"); };
  ACT.stTimer = () => {
    const { h, p } = cur(), t = U().timer;
    if (!p) return;
    if (t && t.pid === p.id) {
      const m = Math.max(1, Math.round((Date.now() - t.start) / 60000));
      U().timer = null; clearInterval(tim);
      Study.addMinutes(h, p, todayStr(), m); redo(); toast(m + " min registrados");
    } else { U().timer = { pid: p.id, start: Date.now() }; render(); }
  };

  /* edital */
  INP.stQ = (el) => { U().q = el.value; const { h, p } = cur(); const box = document.getElementById("stSyl"); if (box && p) box.innerHTML = sylList(h, p); };
  ACT.stToggle = (el, e) => { if (e.target.closest("button[data-act=stSubEdit]")) return; const { p } = cur(), id = el.dataset.s, sb = p.subjects.find((x) => x.id === id), was = U().open[id] === undefined ? p.subjects.length <= 4 : U().open[id]; U().open[id] = !was; render(); };
  ACT.stExpand = (el) => { const { p } = cur(); p.subjects.forEach((s) => (U().open[s.id] = el.dataset.v === "1")); render(); };
  ACT.stTopic = (el) => { const { h, p } = cur(), sb = p.subjects.find((x) => x.id === el.dataset.s), t = sb && sb.topics.find((x) => x.id === el.dataset.t); if (!t) return; t.done = !t.done; redo(); };
  SUBMIT.stTopicAdd = (f, fd) => {
    const { p } = cur(), sb = p && p.subjects.find((x) => x.id === f.dataset.s), t = (fd.get("t") || "").trim();
    if (!sb || !t) return;
    sb.topics.push({ id: uid(), t, done: false });
    redo();
    setTimeout(() => { const i = document.querySelector(`form[data-s="${sb.id}"] input`); i && i.focus(); }, 30);
  };
  let edS = null, edT = null;
  const moveBtns = (act) => `<div class="row st-mv"><button type="button" class="btn sm" data-act="${act}" data-d="-1">${ic("up", 14)} Subir</button><button type="button" class="btn sm" data-act="${act}" data-d="1">${ic("down", 14)} Descer</button></div>`;
  ACT.stSubNew = () => { edS = null; win("Nova matéria", "stSub", `<label class="field"><span>Nome da matéria</span><input type="text" name="name" required placeholder="Ex.: Língua Portuguesa"></label><label class="field"><span>Tópicos (um por linha, opcional)</span><textarea name="bulk" rows="6"></textarea></label>`, { label: "Criar" }); };
  ACT.stSubEdit = (el) => {
    const { p } = cur(), sb = p.subjects.find((x) => x.id === el.dataset.s);
    if (!sb) return;
    edS = sb.id;
    win("Editar matéria", "stSub", `<label class="field"><span>Nome da matéria</span><input type="text" name="name" value="${esc(sb.name)}" required></label>${moveBtns("stSubMove")}<label class="field"><span>Adicionar vários tópicos (um por linha)</span><textarea name="bulk" rows="4"></textarea></label>`, { del: "stSubDel" });
  };
  SUBMIT.stSub = (f, fd) => {
    const { p } = cur(), name = fd.get("name").trim(), lines = (fd.get("bulk") || "").split("\n").map((x) => x.trim()).filter(Boolean);
    if (!p || !name) return;
    let sb = edS && p.subjects.find((x) => x.id === edS);
    if (sb) sb.name = name; else { sb = { id: uid(), name, topics: [] }; p.subjects.push(sb); U().open[sb.id] = true; }
    lines.forEach((t) => sb.topics.push({ id: uid(), t, done: false }));
    closeModal(); redo();
  };
  ACT.stSubMove = (el) => { const { p } = cur(), i = p.subjects.findIndex((x) => x.id === edS), j = i + +el.dataset.d; if (i < 0 || j < 0 || j >= p.subjects.length) return; p.subjects.splice(j, 0, p.subjects.splice(i, 1)[0]); closeModal(); redo(); };
  ACT.stSubDel = () => { const { p } = cur(), sb = p.subjects.find((x) => x.id === edS); if (!sb) return; closeModal(); setTimeout(() => ask("Excluir a matéria “" + sb.name + "” e seus " + sb.topics.length + " tópicos?", "Excluir", () => { p.subjects = p.subjects.filter((x) => x.id !== sb.id); redo(); }, "Excluir matéria"), 0); };
  ACT.stTopicEdit = (el) => {
    const { p } = cur(), sb = p.subjects.find((x) => x.id === el.dataset.s), t = sb && sb.topics.find((x) => x.id === el.dataset.t);
    if (!t) return;
    edS = sb.id; edT = t.id;
    win("Editar tópico", "stTopic", `<label class="field"><span>Tópico</span><textarea name="t" rows="3" required>${esc(t.t)}</textarea></label><label class="field"><span>Anotação (opcional)</span><textarea name="note" rows="3" placeholder="Fontes, dificuldades, onde revisar…">${esc(t.note || "")}</textarea></label><label class="row" style="gap:8px;margin-bottom:10px"><input type="checkbox" name="done" ${t.done ? "checked" : ""}> Já estudei este tópico</label>${moveBtns("stTopicMove")}`, { del: "stTopicDel" });
  };
  SUBMIT.stTopic = (f, fd) => {
    const { p } = cur(), sb = p.subjects.find((x) => x.id === edS), t = sb && sb.topics.find((x) => x.id === edT);
    if (!t) return;
    t.t = fd.get("t").trim() || t.t; t.note = (fd.get("note") || "").trim(); t.done = fd.get("done") === "on";
    if (!t.note) delete t.note;
    closeModal(); redo();
  };
  ACT.stTopicMove = (el) => { const { p } = cur(), sb = p.subjects.find((x) => x.id === edS), i = sb.topics.findIndex((x) => x.id === edT), j = i + +el.dataset.d; if (i < 0 || j < 0 || j >= sb.topics.length) return; sb.topics.splice(j, 0, sb.topics.splice(i, 1)[0]); closeModal(); redo(); };
  ACT.stTopicDel = () => { const { p } = cur(), sb = p.subjects.find((x) => x.id === edS); if (!sb) return; sb.topics = sb.topics.filter((x) => x.id !== edT); closeModal(); redo(); };

  /* importar edital/ementa */
  let impP = null;
  ACT.stImport = (el) => {
    win("Importar edital ou ementa", "stImpGo", `<p class="muted sm">Cole o texto ou envie um PDF, arquivo de texto ou foto. Com uma IA ativa (Ajustes → Recursos de IA) textos bagunçados também são entendidos; sem IA uso regras simples: títulos de matéria e tópicos em lista.</p><textarea id="stImpText" name="text" rows="9" placeholder="Cole aqui o conteúdo programático…"></textarea><div class="row" style="margin-top:8px;gap:8px"><label class="btn st-up">${ic("clip", 15)} PDF, texto ou foto<input type="file" accept=".txt,.md,.csv,.pdf,image/*" hidden data-ch="stImpFile"></label><span id="stImpMsg" class="muted sm"></span></div>`, { label: "Analisar" });
    if (el && el.dataset && el.dataset.text) setTimeout(() => { const t = document.getElementById("stImpText"); if (t) t.value = el.dataset.text; }, 30);
  };
  INP.stImpFile = async (el) => {
    const f = el.files[0], msg = document.getElementById("stImpMsg");
    el.value = "";
    if (!f) return;
    try { const t = await Diet.readFile(f, (s) => { if (msg) msg.textContent = s; }); document.getElementById("stImpText").value = t; if (msg) msg.textContent = t.trim() ? "Texto lido. Toque em Analisar." : "Não encontrei texto no arquivo."; }
    catch (e) { if (msg) msg.textContent = ""; toast(e.message || "Não consegui ler o arquivo", true); }
  };
  async function analyze(text) {
    try { impP = await Study.importText(text); } catch (e) { toast(e.message || "Não consegui analisar", true); return; }
    closeModal();
    setTimeout(() => preview(), 0);
  }
  SUBMIT.stImpGo = (f, fd) => { const t = fd.get("text") || ""; if (t.trim().length < 20) { toast("Cole o texto ou envie um arquivo", true); return; } analyze(t); };
  function preview() {
    const subs = impP.subjects, n = subs.reduce((a, s) => a + s.topics.length, 0), { p } = cur(), has = p && p.subjects.length;
    win("Confira o que foi entendido", "stImpOk", `<p class="muted sm">${impP.source === "ai" ? "Lido por IA" + (impP.provider ? " (" + esc(impP.provider) + ")" : "") : "Leitura simples, sem IA"} · ${subs.length} matéria${subs.length === 1 ? "" : "s"}, ${n} tópicos</p>
     ${subs.length ? "" : `<div class="infobox">Não encontrei matérias neste texto. Use títulos (ex.: “LÍNGUA PORTUGUESA”) com os tópicos em lista, ou ative uma IA em Ajustes.</div>`}
     <ul class="st-prev">${subs.slice(0, 40).map((s) => `<li><b>${esc(s.name)}</b> <span class="muted">${s.topics.length} tópicos</span><div class="sm muted">${esc(s.topics.slice(0, 2).map((t) => t.t).join(" · ").slice(0, 120))}</div></li>`).join("")}</ul>
     ${has && subs.length ? `<div class="field"><span>O que fazer com o conteúdo atual?</span><label class="row" style="gap:8px"><input type="radio" name="mode" value="add" checked> Adicionar ao que já existe</label><label class="row" style="gap:8px"><input type="radio" name="mode" value="replace"> Substituir tudo (perde o que foi marcado)</label></div>` : ""}`, { label: subs.length ? "Usar este conteúdo" : "Voltar" });
  }
  SUBMIT.stImpOk = (f, fd) => {
    const { p } = cur();
    if (!p || !impP.subjects.length) { closeModal(); return; }
    if (fd.get("mode") === "replace") p.subjects = impP.subjects; else p.subjects.push(...impP.subjects);
    if (p.subjects.length > 4) impP.subjects.forEach((s) => (U().open[s.id] = false));
    U().tab = "syl"; closeModal(); redo(); toast("Edital importado");
  };

  /* cronograma */
  let edB = null;
  const dayOpts = (w) => opts(WDORD.map((d) => [d, DSEML[d][0].toUpperCase() + DSEML[d].slice(1)]), w);
  const blkForm = (p, b) => `<div class="grid2"><label class="field"><span>Dia</span><select name="wd">${dayOpts(b.wd)}</select></label><label class="field"><span>Início</span><input type="time" name="start" value="${b.start}" required></label></div>
   <div class="grid2"><label class="field"><span>Duração (min)</span><input type="number" name="min" min="10" step="5" value="${b.min}" required></label><label class="field"><span>Matéria</span><select name="subjectId"><option value="">Estudo livre</option>${opts(p.subjects.map((s) => [s.id, s.name]), b.subjectId || "")}</select></label></div>
   <label class="field"><span>Descrição (opcional)</span><input type="text" name="label" value="${esc(b.label || "")}" placeholder="Ex.: Revisão, simulado, resolver questões"></label>`;
  ACT.stBlkNew = (el) => { const { p } = cur(); edB = null; win("Novo bloco de estudo", "stBlk", blkForm(p, { wd: el && el.dataset && el.dataset.wd !== undefined ? +el.dataset.wd : 1, start: "19:00", min: 60 }), { label: "Adicionar" }); };
  ACT.stBlkEdit = (el) => { const { p } = cur(), b = p.schedule.find((x) => x.id === el.dataset.b); if (!b) return; edB = b.id; win("Editar bloco", "stBlk", blkForm(p, b), { del: "stBlkDel" }); };
  SUBMIT.stBlk = (f, fd) => {
    const { p } = cur(), o = { wd: +fd.get("wd"), start: fd.get("start"), min: Math.max(10, +fd.get("min") || 60), subjectId: fd.get("subjectId") || null, label: (fd.get("label") || "").trim() };
    if (edB) Object.assign(p.schedule.find((x) => x.id === edB), o); else p.schedule.push({ id: uid(), ...o });
    closeModal(); redo();
  };
  ACT.stBlkDel = () => { const { h, p } = cur(); p.schedule = p.schedule.filter((x) => x.id !== edB); Object.keys(p.log).forEach((d) => { if (p.log[d].blocks) delete p.log[d].blocks[edB]; }); closeModal(); redo(); };
  ACT.stGen = () => {
    const { p } = cur(), n = p.schedule.length;
    win("Gerar cronograma sugerido", "stGen", `<p class="muted sm">Distribuo as matérias em rodízio nos dias escolhidos, com mais tempo para as que têm mais tópicos pendentes.</p>
     <div class="field"><span>Dias de estudo</span><div class="st-days">${WDORD.map((w) => `<label class="wd"><input type="checkbox" name="wd" value="${w}" ${w >= 1 && w <= 5 ? "checked" : ""}><span>${DSEM[w]}</span></label>`).join("")}</div></div>
     <div class="grid2"><label class="field"><span>Começar às</span><input type="time" name="start" value="19:00" required></label><label class="field"><span>Horas por dia</span><input type="number" name="hours" min="0.5" max="12" step="0.5" value="2" required></label></div>
     <label class="field"><span>Duração de cada bloco</span><select name="block">${opts([[30, "30 min"], [45, "45 min"], [60, "1 hora"], [90, "1h30"], [120, "2 horas"]], 60)}</select></label>
     ${n ? `<label class="row" style="gap:8px"><input type="checkbox" name="ok"> Substituir os ${n} blocos atuais</label>` : ""}`, { label: "Gerar" });
  };
  SUBMIT.stGen = (f, fd) => {
    const { p } = cur(), days = fd.getAll("wd").map(Number);
    if (!days.length) { toast("Escolha ao menos um dia", true); return; }
    if (p.schedule.length && fd.get("ok") !== "on") { toast("Marque “Substituir os blocos atuais” para continuar", true); return; }
    p.schedule = Study.generate(p, { days, start: fd.get("start"), hours: +fd.get("hours"), block: +fd.get("block") });
    U().tab = "sch"; closeModal(); redo(); toast(p.schedule.length + " blocos criados");
  };

  /* arquivos */
  INP.stFileAdd = async (el) => {
    const L = [...el.files], { p } = cur();
    el.value = "";
    for (const f of L) { try { p.files.push(await Files.put(f)); } catch (e) { toast(e.message || "Não foi possível anexar", true); } }
    redo();
  };
  ACT.stFileOpen = (el, e) => { e.preventDefault(); const { p } = cur(), f = p.files.find((x) => x.id === el.dataset.fid); f && Files.open(f.id, f.name, p.files.map((x) => ({ id: x.id, name: x.name }))); };
  ACT.stFileDel = (el) => { const { p } = cur(), f = p.files.find((x) => x.id === el.dataset.fid); if (!f) return; ask("Remover “" + f.name + "”?", "Remover", () => { Files.remove(f.id); p.files = p.files.filter((x) => x.id !== f.id); redo(); }, "Remover arquivo"); };
  ACT.stFileRead = async (el) => {
    const { p } = cur(), f = p.files.find((x) => x.id === el.dataset.fid), blob = f && await Files.blob(f.id);
    if (!blob) { toast("Arquivo indisponível neste aparelho", true); return; }
    toast("Lendo o arquivo…");
    try { const t = await Diet.readFile(new File([blob], f.name, { type: f.type || blob.type }), (s) => toast(s)); await analyze(t); }
    catch (e) { toast(e.message || "Não consegui ler o arquivo", true); }
  };

  /* ================= registro no hub ================= */
  Routine.register("study", {
    label: "Estudos", icon: "book", desc: "Concurso, prova ou curso: edital, cronograma e progresso",
    defaults: () => ({ study: { projects: [] } }),
    summary: (h) => Study.summary(h), today: (h, d) => Study.today(h, d), isDone: (h, d) => Study.isDone(h, d), page, hydrate
  });
  return { page, hydrate };
})();

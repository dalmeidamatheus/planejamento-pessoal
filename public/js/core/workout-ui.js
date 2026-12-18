"use strict";
/* Tela do Treino (tipo de rotina "workout" do hub Rotina), compartilhada por desktop e celular. As ações (ACT.wk*) são as mesmas nos dois;
   só a forma de abrir janelas muda (modal no desktop, sheet no celular). */
const WU = (() => {
  ui.workout = Object.assign({ date: null, dayId: null, rest: null, info: null }, ui.workout);
  const U = () => ui.workout, isM = () => typeof MV !== "undefined";
  const sheet = (html) => (isM() ? openLayer(html, { tall: true }) : modal(html, { wide: true }));
  const closeAct = () => (isM() ? "layerClose" : "close");
  const ask = (msg, label, fn, title) => (isM() ? mConfirm(msg, label, fn, { title, danger: false }) : confirmAsk(msg, fn, { yes: label, danger: false, title }));
  const date = () => U().date || todayStr();
  const plan = () => Workout.W().plan;
  const curDay = () => { const p = plan(); if (!p) return null; const d = Workout.dayOf(U().dayId); return d || Workout.dayOf(Workout.defaultDay(date())) || p.days[0]; };
  const fmtRest = (s) => (s >= 60 ? Math.floor(s / 60) + "min" + (s % 60 ? pad(s % 60) : "") : s + "s");
  const clock = (s) => Math.floor(s / 60) + ":" + pad(s % 60);

  /* ----- animação: alterna os 2 quadros de cada exercício ----- */
  let flip = 0, animT = null;
  function tick() {
    if (document.hidden) return;
    flip ^= 1;
    document.querySelectorAll("img.wk-img[data-f1]").forEach((im) => { const u = flip ? im.dataset.f1 : im.dataset.f0; if (im.getAttribute("src") !== u) im.src = u; });
  }
  async function hydrate() {
    if (!plan()) return;
    if (U().rest) { clearInterval(restT); restT = setInterval(paintRest, 250); paintRest(); }
    if (!animT) animT = setInterval(tick, 800);
    const imgs = [...document.querySelectorAll("img.wk-img[data-k]:not([data-f0])")];
    if (!imgs.length && !plan().days.some((d) => d.exercises.some((e) => !e.exKey && !e.noImg))) return;
    const index = await Workout.loadIndex();
    if (!index.length) return;
    if (await Workout.autoMatch()) { render(); return; }
    document.querySelectorAll("img.wk-img[data-k]:not([data-f0])").forEach((im) => {
      const ex = Workout.byKey(im.dataset.k);
      if (!ex) return;
      im.dataset.f0 = Workout.imgUrl(ex, 0);
      if (ex.images.length > 1) im.dataset.f1 = Workout.imgUrl(ex, 1);
      im.src = im.dataset.f0;
      im.classList.add("ok");
    });
  }
  const thumb = (ex, big) => (ex.exKey ? `<img class="wk-img ${big ? "big" : ""}" data-k="${esc(ex.exKey)}" alt="${esc(ex.name)}" loading="lazy">` : `<span class="wk-noimg">${ic("video", big ? 40 : 24)}</span>`);

  /* ----- descanso ----- */
  let restT = null;
  function paintRest() {
    const r = U().rest, el = document.getElementById("wkRest");
    if (!r) { clearInterval(restT); return; }
    const left = Math.ceil((r.until - Date.now()) / 1000);
    if (el) {
      el.classList.remove("hidden");
      el.querySelector(".wk-rt").textContent = left > 0 ? clock(left) : "Pronto";
      el.querySelector(".wk-rl").textContent = left > 0 ? "Descanso · " + r.label : "Descanso concluído";
    }
    if (left <= 0 && !r.buzzed) { r.buzzed = true; try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {} }
    if (left <= -3) { U().rest = null; clearInterval(restT); el && el.classList.add("hidden"); }
  }
  function restStart(sec, label) {
    if (!sec) return;
    U().rest = { until: Date.now() + sec * 1000, label };
    clearInterval(restT);
    restT = setInterval(paintRest, 250);
    paintRest();
  }
  const restHtml = () => `<div id="wkRest" class="wk-rest ${U().rest ? "" : "hidden"}"><span class="wk-rt"></span><span class="wk-rl grow"></span><button class="btn sm" data-act="wkRestStop">Pular</button></div>`;

  /* ----- telas ----- */
  const ring = (pct) => { const r = 34, c = 2 * Math.PI * r; return `<svg class="wk-ring" viewBox="0 0 80 80" role="img" aria-label="${pct}% feito"><circle cx="40" cy="40" r="${r}" class="bg"/><circle cx="40" cy="40" r="${r}" class="fg" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle" class="t">${pct}%</text></svg>`; };
  const importCard = () => `<div class="wk-card wk-import"><h2>Importar ficha de treino</h2>
   <p class="muted">Cole o treino da academia ou envie um PDF, texto ou foto da ficha. Eu separo os dias, os exercícios, as séries e o descanso, e busco uma imagem animada de cada exercício.</p>
   <textarea id="wkText" rows="10" placeholder="Ex.:&#10;Treino A - Peito e tríceps&#10;Supino reto 4x10&#10;Tríceps pulley 3x12 descanso 60s"></textarea>
   <div class="wk-actions"><label class="btn fpick">${ic("clip", 14)} Enviar PDF, texto ou foto<input type="file" accept=".txt,.md,.csv,.tsv,.pdf,image/*" hidden data-ch="wkFile"></label><span id="wkMsg" class="muted sm grow"></span><button class="btn primary" data-act="wkAnalyze">Analisar treino</button></div></div>`;
  function exHtml(x, d, e, dt, next) {
    const l = Workout.exLog(e, x), n = Math.min(l.sets || 0, x.sets), done = n >= x.sets, isNext = !done && next && next.id === x.id, last = Workout.lastLoad(x, dt, d.id);
    const meta = [x.sets + " × " + x.reps, x.rest ? "descanso " + fmtRest(x.rest) : "", last ? "última vez " + esc(last.load) + " kg" : ""].filter(Boolean).join(" · ");
    const load = `<label class="wk-load"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="0" value="${esc(l.load || "")}" data-in="wkLoad" data-id="${x.id}" aria-label="Carga em kg"> kg</label>`;
    const circles = Array.from({ length: x.sets }, (_, i) => `<button class="wk-set ${i < n ? "on" : ""}" data-act="wkSet" data-id="${x.id}" data-i="${i}" aria-label="Série ${i + 1}">${i < n ? ic("check", isNext ? 20 : 15) : i + 1}</button>`).join("");
    const nextBtn = isNext ? `<button class="btn primary wk-next" data-act="wkNext" data-id="${x.id}">${n ? "Série " + (n + 1) + " concluída" : "Série concluída"}</button>` : "";
    return `<div class="wk-ex ${done ? "done" : ""} ${isNext ? "next" : ""}" id="wkx-${x.id}"><button class="wk-thumb" data-act="wkInfo" data-id="${x.id}" aria-label="Ver como fazer ${esc(x.name)}">${thumb(x)}</button>
     <div class="wk-main"><div class="wk-t">${isNext ? '<span class="wk-tag">Agora</span>' : ""}<b>${esc(x.name)}</b>${done ? `<span class="wk-ok">${ic("check", 13)}</span>` : ""}<button class="icon-btn wk-pen" data-act="wkInfo" data-id="${x.id}" aria-label="Editar exercício" title="Editar exercício">${ic("edit", 14)}</button></div>
      <div class="wk-s">${meta}${x.note ? ` · <i>${esc(x.note)}</i>` : ""}</div>
      <div class="wk-sets">${circles}</div>
      <div class="wk-row">${nextBtn}${load}</div></div></div>`;
  }
  const shortName = (n) => String(n).split(" — ")[0];
  function view() {
    const p = plan();
    if (!p) return importCard();
    const dt = date(), d = curDay(), e = Workout.entry(dt, d.id), pr = Workout.progress(d, e), hist = Workout.history(10), isToday = dt === todayStr();
    const started = Workout.isStarted(e), fin = !!(e && e.finished), next = d.exercises.find((x) => (Workout.exLog(e, x).sets || 0) < x.sets) || null;
    const mins = fin && e.t0 && e.ts > e.t0 ? " · " + Math.max(1, Math.round((e.ts - e.t0) / 60000)) + " min" : "";
    const cta = fin ? `<div class="wk-fin">${ic("check", 18)} <span class="grow">Treino finalizado${mins}</span><button class="btn sm ghost" data-act="wkReopen">Reabrir</button></div>`
      : !started ? `<button class="btn primary wk-cta" data-act="wkStart">Começar treino</button>`
      : pr.setsLeft ? `<button class="btn primary wk-cta" data-act="wkContinue">Continuar${next ? " · " + esc(next.name) : ""}</button>`
      : `<button class="btn primary wk-cta" data-act="wkFinish">Finalizar treino</button>`;
    const histRows = hist.map((h) => `<button class="wk-h" data-act="wkOpen" data-k="${esc(h.k)}"><span class="wk-hd">${fmtDay(h.date)}</span><span class="grow ell">${esc(h.dayName)}</span><span class="muted sm">${h.finished ? (h.mins ? h.mins + " min · " : "") + "finalizado" : "incompleto"}</span><b>${h.pct}%</b></button>`).join("");
    return `<div class="wk">
    <div class="wk-head"><div class="wk-hl"><div class="wk-eyebrow">${isToday ? "Hoje" : esc(fmtDayL(dt))} · ${fmtDay(dt)}</div><h2 class="wk-day">${esc(d.name)}</h2>
      <div class="wk-sub">${pr.exDone} de ${pr.exTotal} exercícios${pr.setsLeft ? " · " + pr.setsLeft + " série" + (pr.setsLeft > 1 ? "s" : "") + " restante" + (pr.setsLeft > 1 ? "s" : "") : ""}</div></div>
      ${ring(pr.pct)}
      <details class="wk-menu"><summary class="icon-btn" aria-label="Mais opções" title="Mais opções">${ic("more", 18)}</summary><div class="wk-mpop">
        <div class="wk-mrow"><button class="icon-btn" data-act="wkShift" data-n="-1" aria-label="Dia anterior">${ic("left", 16)}</button><span class="grow">${isToday ? "Hoje" : fmtDay(dt)}</span>${isToday ? "" : `<button class="btn sm" data-act="wkToday">Hoje</button>`}<button class="icon-btn" data-act="wkShift" data-n="1" aria-label="Próximo dia">${ic("right", 16)}</button></div>
        <label class="wk-mrow">Treino<select class="grow" data-ch="wkDay" aria-label="Treino do dia">${p.days.map((x) => `<option value="${x.id}" ${x.id === d.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
        <button class="wk-mi" data-act="wkEditPlan">${ic("edit", 16)} Editar treino</button>
        ${pr.setsLeft ? `<button class="wk-mi" data-act="wkAll">${ic("check", 16)} Completar treino inteiro</button>` : ""}
        <button class="wk-mi" data-act="wkHist">${ic("clock", 16)} Histórico</button>
        <button class="wk-mi" data-act="wkReplace">${ic("repeat", 16)} Trocar plano</button></div></details></div>
    <div class="wk-bar"><i style="width:${pr.pct}%"></i></div>
    <div class="wk-ctabox">${cta}</div>
    <div class="wk-list">${d.exercises.map((x) => exHtml(x, d, e, dt, next)).join("")}</div>
    ${restHtml()}
    <details class="wk-histbox" id="wkHist"><summary>Histórico <small>${hist.length}</small></summary>${hist.length ? `<div class="wk-hist">${histRows}</div>` : '<div class="sm muted" style="padding:8px 0">Nenhum treino registrado ainda.</div>'}</details></div>`;
  }
  document.addEventListener("click", (ev) => { document.querySelectorAll("details.wk-menu[open]").forEach((m) => { if (!m.contains(ev.target)) m.removeAttribute("open"); }); });
  const toNext = () => setTimeout(() => { const n = document.querySelector(".wk-ex.next") || document.querySelector(".wk-ex"); n && n.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60);
  ACT.wkStart = () => { Workout.start(date(), curDay().id); render(); toNext(); };
  ACT.wkContinue = () => toNext();
  ACT.wkHist = () => { const h = document.getElementById("wkHist"); if (!h) return; document.querySelectorAll("details.wk-menu").forEach((m) => m.removeAttribute("open")); h.open = true; h.scrollIntoView({ behavior: "smooth", block: "start" }); };

  /* ----- ações ----- */
  let pending = null;
  INP.wkFile = async (el) => {
    const f = el.files[0], msg = document.getElementById("wkMsg");
    el.value = "";
    if (!f) return;
    try {
      const t = await Diet.readFile(f, (s) => { msg.textContent = s; });
      document.getElementById("wkText").value = t;
      msg.textContent = t.trim() ? "Texto lido. Confira e toque em Analisar treino." : "Não encontrei texto no arquivo.";
    } catch (x) { msg.textContent = ""; toast(x.message || "Não consegui ler o arquivo", true); }
  };
  ACT.wkAnalyze = async () => {
    const text = (document.getElementById("wkText") || {}).value || "", btn = document.querySelector('[data-act="wkAnalyze"]');
    if (text.trim().length < 15) { toast("Cole o treino ou envie um arquivo", true); return; }
    btn.disabled = true; btn.textContent = "Analisando…";
    try { pending = await Workout.importText(text); } catch (e) { toast(e.message || "Não consegui analisar", true); return; } finally { btn.disabled = false; btn.textContent = "Analisar treino"; }
    const pl = pending.plan, ok = Workout.planOk(pl);
    const nEx = pl.days.reduce((a, d) => a + d.exercises.length, 0);
    sheet(`<div class="wk-sheet"><div class="wk-sh"><h2>Confira o que foi entendido</h2><button class="icon-btn" data-act="${closeAct()}" aria-label="Fechar">${ic("x")}</button></div>
     <p class="sm muted">${pending.source === "ai" ? "Lido por IA" + (pending.provider ? " (" + esc(pending.provider) + ")" : "") : "Leitura local simples (sem IA)"} · ${pl.days.length} dia${pl.days.length > 1 ? "s" : ""}, ${nEx} exercícios</p>
     ${ok ? "" : `<div class="wk-warn">Não consegui identificar exercícios. Use um dia por bloco ("Treino A", "Segunda-feira") e uma linha por exercício com as séries, como "Supino reto 4x10". Para textos livres, ative uma IA em Ajustes → Recursos de IA.</div>`}
     <div class="wk-prev">${pl.days.map((d) => `<div class="wk-pd"><b>${esc(d.name)}</b><ul>${d.exercises.map((x) => `<li>${esc(x.name)} <span class="muted">${x.sets}×${esc(x.reps)}${x.rest ? " · " + fmtRest(x.rest) : ""}</span></li>`).join("")}</ul></div>`).join("")}</div>
     <div class="wk-actions"><button class="btn grow" data-act="${closeAct()}">Voltar</button>${ok ? `<button class="btn primary grow" data-act="wkConfirm">Usar este plano</button>` : ""}</div></div>`);
  };
  ACT.wkConfirm = () => { Workout.setPlan(pending.plan); U().dayId = null; U().date = null; closeModal(); render(); toast("Treino importado"); };
  ACT.wkReplace = () => ask("Importar um novo cronograma substitui o atual. O histórico dos treinos já feitos é mantido.", "Trocar plano", () => { Workout.W().plan = null; save(); render(); }, "Trocar o plano?");
  ACT.wkShift = (el) => { U().date = ymd(addDays(wd(date()), +el.dataset.n)); U().dayId = null; render(); };
  ACT.wkToday = () => { U().date = null; U().dayId = null; render(); };
  INP.wkDay = (el) => { U().dayId = el.value; render(); };
  ACT.wkOpen = (el) => { const l = Workout.W().log[el.dataset.k]; if (!l) return; U().date = l.date; U().dayId = l.dayId; render(); };
  const exById = (id) => { const d = curDay(); return d && d.exercises.find((x) => x.id === id); };
  ACT.wkSet = (el) => {
    const x = exById(el.dataset.id), d = curDay();
    if (!x) return;
    const before = Workout.exLog(Workout.entry(date(), d.id), x).sets || 0, l = Workout.tapSet(date(), d.id, x, +el.dataset.i);
    render();
    if (l.sets > before && l.sets < x.sets) restStart(x.rest, x.name);
  };
  ACT.wkNext = (el) => {
    const x = exById(el.dataset.id), d = curDay();
    if (!x) return;
    const l = Workout.addSet(date(), d.id, x);
    render();
    if (l.sets < x.sets) restStart(x.rest, x.name); else { U().rest = null; paintRest(); toast(x.name + ": todas as séries feitas"); }
  };
  INP.wkLoad = (el) => { const x = exById(el.dataset.id), d = curDay(); x && Workout.setLoad(date(), d.id, x, el.value); };
  ACT.wkAll = () => { Workout.completeAll(date(), curDay().id); U().rest = null; render(); toast("Treino completo: todas as séries marcadas"); };
  ACT.wkFinish = () => { const d = curDay(); Workout.finish(date(), d.id); U().rest = null; render(); toast("Treino finalizado: " + Workout.progress(d, Workout.entry(date(), d.id)).pct + "% feito"); };
  ACT.wkReopen = () => { Workout.reopen(date(), curDay().id); render(); };
  ACT.wkRestStop = () => { U().rest = null; clearInterval(restT); const el = document.getElementById("wkRest"); el && el.classList.add("hidden"); };

  /* ----- detalhe do exercício (animação grande, músculos, instruções, trocar imagem, editar séries) ----- */
  ACT.wkInfo = async (el) => {
    const x = exById(el.dataset.id), d = curDay();
    if (!x) return;
    U().info = { dayId: d.id, exId: x.id };
    await Workout.loadIndex();
    const ex = x.exKey ? Workout.byKey(x.exKey) : null;
    const muscles = ex ? ex.primaryMuscles.map((m) => Workout.MUSCLE_PT[m] || m).join(", ") : "";
    sheet(`<div class="wk-sheet"><div class="wk-sh"><h2>${esc(x.name)}</h2><button class="icon-btn" data-act="${closeAct()}" aria-label="Fechar">${ic("x")}</button></div>
     <div class="wk-bigbox">${thumb(x, true)}</div>
     ${ex ? `<div class="sm"><b>${esc(ex.name)}</b>${muscles ? " · " + esc(muscles) : ""}${ex.equipment ? " · " + esc(ex.equipment) : ""}</div>` : `<div class="sm muted">${x.noImg ? "Não encontrei uma imagem para este exercício. Use “Trocar imagem”." : "Carregando imagem…"}</div>`}
     ${ex && ex.instructions.length ? `<details class="wk-det"><summary>Como executar (inglês)</summary><ol>${ex.instructions.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details>` : ""}
     <label class="wk-fl">Nome do exercício<input type="text" id="wkEn" value="${esc(x.name)}"></label><div class="wk-edit"><label>Séries<input type="number" id="wkEs" min="1" max="20" value="${x.sets}"></label><label>Repetições<input type="text" id="wkEr" value="${esc(x.reps)}"></label><label>Descanso (s)<input type="number" id="wkEd" min="0" max="600" step="5" value="${x.rest || ""}"></label></div>
     <label class="wk-fl">Observação<input type="text" id="wkEo" value="${esc(x.note || "")}" placeholder="Ex.: drop set na última"></label><div class="wk-det"><button class="btn" data-act="wkSugL" type="button">Sugestões de troca</button><div id="wkSugBox" class="wk-res"></div></div><details class="wk-det"><summary>Trocar imagem</summary><input type="search" class="wk-q" id="wkQ" placeholder="Buscar em português ou inglês (ex.: supino, squat)" data-in="wkSearch"><div id="wkRes" class="wk-res"></div></details>
     <div class="wk-actions"><button class="btn primary grow" data-act="wkSaveEx">Salvar</button></div></div>`);
    hydrate();
  };
  ACT.wkSaveEx = async () => {
    const i = U().info;
    if (!i) return;
    const x = Workout.dayOf(i.dayId).exercises.find((e) => e.id === i.exId), nm = document.getElementById("wkEn").value.trim(), renamed = nm && norm(nm) !== norm(x.name);
    Workout.updateEx(i.dayId, i.exId, { name: nm, note: document.getElementById("wkEo").value, sets: document.getElementById("wkEs").value, reps: document.getElementById("wkEr").value || undefined, rest: document.getElementById("wkEd").value });
    if (renamed) await rematch(i.dayId, i.exId);
    closeModal(); render();
  };
  let qT = null;
  INP.wkSearch = (el) => {
    clearTimeout(qT);
    qT = setTimeout(async () => {
      const index = await Workout.loadIndex(), box = document.getElementById("wkRes");
      if (!box) return;
      if (!index.length) { box.innerHTML = '<div class="sm muted">Sem conexão com o banco de imagens.</div>'; return; }
      const r = Workout.search(index, el.value);
      box.innerHTML = r.length ? r.map((e) => `<button class="wk-pick" data-act="wkPick" data-k="${esc(e.id)}"><img src="${Workout.imgUrl(e, 0)}" alt="" loading="lazy"><span>${esc(e.name)}</span></button>`).join("") : '<div class="sm muted">Nada encontrado.</div>';
    }, 250);
  };
  ACT.wkPick = (el) => { const i = U().info; Workout.updateEx(i.dayId, i.exId, { exKey: el.dataset.k }); closeModal(); render(); };


  /* ----- re-casar imagem quando o nome muda ----- */
  async function rematch(dayId, exId) {
    const x = Workout.dayOf(dayId).exercises.find((e) => e.id === exId), index = await Workout.loadIndex(), m = index.length ? Workout.matchOne(index, x.name) : null;
    Workout.updateEx(dayId, exId, m ? { exKey: m.id } : { exKey: null, noImg: true });
  }
  /* ----- sugestões de troca (mesmo músculo, equipamento parecido primeiro) ----- */
  async function sugHtml(x, ctx, d, e) {
    const index = await Workout.loadIndex();
    if (!index.length) return '<div class="sm muted">Sem conexão com o banco de exercícios.</div>';
    const L = Workout.suggest(index, x);
    if (!L.length) return '<div class="sm muted">Não achei alternativas para este exercício. Use “Trocar imagem” para escolher um exercício.</div>';
    return L.map(({ e: ex, pt }) => '<button type="button" class="wk-pick" data-act="wkSugPick" data-ctx="' + ctx + '" data-d="' + d + '" data-e="' + e + '" data-k="' + esc(ex.id) + '" data-n="' + esc(pt || ex.name) + '"><img src="' + Workout.imgUrl(ex, 0) + '" alt="" loading="lazy"><span>' + esc(pt || ex.name) + '</span>' + (pt ? '<small>' + esc(ex.name) + '</small>' : "") + '</button>').join("");
  }
  ACT.wkSugL = async () => {
    const i = U().info, x = Workout.dayOf(i.dayId).exercises.find((q) => q.id === i.exId), box = document.getElementById("wkSugBox");
    box.innerHTML = '<div class="sm muted">Buscando…</div>';
    box.innerHTML = await sugHtml(x, "l", 0, 0);
  };
  ACT.wkSugPick = (el) => {
    const k = el.dataset.k, nm = el.dataset.n;
    if (el.dataset.ctx === "l") { const i = U().info; Workout.updateEx(i.dayId, i.exId, { name: nm, exKey: k }); closeModal(); render(); toast("Exercício trocado: " + nm); return; }
    const x = draft.days[+el.dataset.d].exercises[+el.dataset.e];
    x.name = nm; x.exKey = k; delete x.noImg;
    edPaint();
  };
  /* ----- editor do plano inteiro (lápis do cabeçalho) ----- */
  let draft = null;
  const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const edEx = (x, di, xi) => '<div class="wk-ed-ex"><div class="wk-ed-top"><span class="wk-ed-th">' + thumb(x) + '</span><input type="text" class="wk-ed-n" value="' + esc(x.name) + '" data-ch="wkEName" data-d="' + di + '" data-e="' + xi + '" placeholder="Nome do exercício" aria-label="Nome do exercício">'
    + '<button type="button" class="icon-btn" data-act="wkEMove" data-d="' + di + '" data-e="' + xi + '" data-n="-1" aria-label="Subir">' + ic("up", 16) + '</button><button type="button" class="icon-btn" data-act="wkEMove" data-d="' + di + '" data-e="' + xi + '" data-n="1" aria-label="Descer">' + ic("down", 16) + '</button><button type="button" class="icon-btn" data-act="wkEDel" data-d="' + di + '" data-e="' + xi + '" aria-label="Remover exercício">' + ic("trash", 16) + '</button></div>'
    + '<div class="wk-ed-f"><label>Séries<input type="number" min="1" max="20" value="' + x.sets + '" data-in="wkEF" data-f="sets" data-d="' + di + '" data-e="' + xi + '"></label><label>Reps<input type="text" value="' + esc(x.reps) + '" data-in="wkEF" data-f="reps" data-d="' + di + '" data-e="' + xi + '"></label><label>Descanso (s)<input type="number" min="0" max="600" step="5" value="' + (x.rest || "") + '" data-in="wkEF" data-f="rest" data-d="' + di + '" data-e="' + xi + '"></label><label class="wk-ed-note">Observação<input type="text" value="' + esc(x.note || "") + '" data-in="wkEF" data-f="note" data-d="' + di + '" data-e="' + xi + '"></label></div>'
    + '<div class="wk-ed-s"><button type="button" class="btn sm" data-act="wkSugD" data-d="' + di + '" data-e="' + xi + '">Sugestões de troca</button></div><div class="wk-res" id="wkSug-' + di + '-' + xi + '"></div></div>';
  const edDay = (d, di) => '<div class="wk-ed-day"><div class="wk-ed-dh"><input type="text" class="wk-ed-dn" value="' + esc(d.name) + '" data-in="wkDName" data-d="' + di + '" aria-label="Nome do dia"><select data-ch="wkDWeek" data-d="' + di + '" aria-label="Dia da semana"><option value="">Qualquer dia</option>' + DOW.map((n, i) => '<option value="' + i + '" ' + (d.weekday === i ? "selected" : "") + '>' + n + '</option>').join("") + '</select>'
    + '<button type="button" class="icon-btn" data-act="wkDMove" data-d="' + di + '" data-n="-1" aria-label="Subir dia">' + ic("up", 16) + '</button><button type="button" class="icon-btn" data-act="wkDMove" data-d="' + di + '" data-n="1" aria-label="Descer dia">' + ic("down", 16) + '</button><button type="button" class="icon-btn" data-act="wkDDel" data-d="' + di + '" aria-label="Remover dia">' + ic("trash", 16) + '</button></div>'
    + d.exercises.map((x, xi) => edEx(x, di, xi)).join("") + '<button type="button" class="btn sm" data-act="wkEAdd" data-d="' + di + '">' + ic("plus", 14) + ' Adicionar exercício</button></div>';
  function edPaint() { const b = document.getElementById("wkEd"); if (b) { b.innerHTML = draft.days.map(edDay).join(""); hydrate(); } }
  ACT.wkEditPlan = () => {
    draft = JSON.parse(JSON.stringify(plan()));
    sheet('<form id="wkEdForm" data-form="wkEdForm" class="wk-sheet wk-editor"><div class="wk-sh"><h2>Editar treino</h2><button type="button" class="icon-btn" data-act="' + closeAct() + '" aria-label="Fechar">' + ic("x") + '</button></div>'
      + '<div id="wkEd"></div><button type="button" class="btn" data-act="wkDAdd" style="margin-top:8px">' + ic("plus", 14) + ' Adicionar dia</button>'
      + '<div class="wk-actions"><button type="button" class="btn grow" data-act="' + closeAct() + '">Cancelar</button><button class="btn primary grow">Salvar treino</button></div></form>');
    const f = document.getElementById("wkEdForm");
    f.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });
    edPaint();
  };
  const dx = (el) => draft.days[+el.dataset.d], ex = (el) => dx(el).exercises[+el.dataset.e];
  INP.wkDName = (el) => { dx(el).name = el.value; };
  INP.wkDWeek = (el) => { dx(el).weekday = el.value === "" ? null : +el.value; };
  INP.wkEF = (el) => { const x = ex(el), f = el.dataset.f; x[f] = f === "sets" ? parseInt(el.value, 10) || 1 : f === "rest" ? (el.value ? parseInt(el.value, 10) || null : null) : el.value; };
  INP.wkEName = async (el) => {
    const x = ex(el); x.name = el.value.trim();
    const index = await Workout.loadIndex(), m = x.name && index.length ? Workout.matchOne(index, x.name) : null;
    x.exKey = m ? m.id : null; if (!m) x.noImg = true; else delete x.noImg;
    edPaint();
  };
  const mv = (a, i, n) => { const j = i + n; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); };
  ACT.wkDAdd = () => { draft.days.push({ id: "d" + uid(), name: "Treino " + String.fromCharCode(65 + draft.days.length), weekday: null, exercises: [{ id: "e" + uid(), name: "", sets: 3, reps: "10", rest: null, note: "", exKey: null }] }); edPaint(); };
  ACT.wkDDel = (el) => { if (draft.days.length <= 1) { toast("O plano precisa ter ao menos um dia", true); return; } draft.days.splice(+el.dataset.d, 1); edPaint(); };
  ACT.wkDMove = (el) => { mv(draft.days, +el.dataset.d, +el.dataset.n); edPaint(); };
  ACT.wkEAdd = (el) => { dx(el).exercises.push({ id: "e" + uid(), name: "", sets: 3, reps: "10", rest: null, note: "", exKey: null }); edPaint(); };
  ACT.wkEDel = (el) => { dx(el).exercises.splice(+el.dataset.e, 1); edPaint(); };
  ACT.wkEMove = (el) => { mv(dx(el).exercises, +el.dataset.e, +el.dataset.n); edPaint(); };
  ACT.wkSugD = async (el) => {
    const box = document.getElementById("wkSug-" + el.dataset.d + "-" + el.dataset.e);
    box.innerHTML = '<div class="sm muted">Buscando…</div>';
    box.innerHTML = await sugHtml(ex(el), "d", el.dataset.d, el.dataset.e);
  };
  function edSave() {
    draft.days.forEach((d) => { d.exercises = d.exercises.filter((x) => String(x.name || "").trim()); });
    draft.days = draft.days.filter((d) => d.exercises.length);
    try { Workout.applyPlan(draft); } catch (e) { toast(e.message, true); return; }
    closeModal(); render(); toast("Treino atualizado");
  }
  ACT.wkEdSave = edSave;
  SUBMIT.wkEdForm = edSave;

  /* ----- tipo de rotina "workout" no hub Rotina ----- */
  ACT.wkOpenFromHub = (el) => {
    const id = el && el.dataset && el.dataset.id;
    if (typeof ACT.rtOpen === "function") return ACT.rtOpen({ dataset: { id } });
    if (typeof Routine !== "undefined" && typeof Routine.open === "function") return Routine.open(id);
    toast("Abra o Treino pela aba Rotina");
  };
  if (typeof Routine !== "undefined") {
    Routine.register("workout", {
      label: "Treino", icon: "dumbbell", desc: "Ficha de academia com imagens, séries e histórico",
      defaults() { return {}; },
      summary() {
        const p = Workout.W().plan;
        if (!p) return { line: "Importe sua ficha", sub: "Treino de academia", pct: 0 };
        const t = todayStr(), d = Workout.dayOf(Workout.defaultDay(t)), pr = Workout.progress(d, Workout.entry(t, d.id));
        return { line: Workout.finishedOn(t) ? "Treino finalizado hoje" : shortName(d.name) + " hoje", sub: pr.pct + "% feito", pct: pr.pct };
      },
      today(h, dt) {
        const p = Workout.W().plan;
        if (!p) return [{ key: "wk", label: "Importar ficha de treino", done: false, act: "wkOpenFromHub", data: { id: h.id } }];
        const d = Workout.dayOf(Workout.defaultDay(dt)), pr = Workout.progress(d, Workout.entry(dt, d.id)), fin = Workout.finishedOn(dt);
        return [{ key: "wk", label: shortName(d.name), sub: fin ? "finalizado" : pr.exLeft ? "faltam " + pr.exLeft + " exercício" + (pr.exLeft > 1 ? "s" : "") : "pronto para finalizar", done: fin, act: "wkOpenFromHub", data: { id: h.id } }];
      },
      isDone(h, dt) { return Workout.finishedOn(dt); },
      page(h) { if (h && h.id) Workout.W().habitId = h.id; return view(); },
      hydrate() { return hydrate(); }
    });
  }

  return { view, hydrate, U };
})();

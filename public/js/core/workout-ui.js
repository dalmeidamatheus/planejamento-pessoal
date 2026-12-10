"use strict";
/* Tela do Treino, compartilhada por desktop (aba dentro de Hábitos) e celular. As ações (ACT.wk*) são as mesmas nos dois;
   só a forma de abrir janelas muda (modal no desktop, sheet no celular). */
const WU = (() => {
  ui.workout = Object.assign({ tab: "habits", date: null, dayId: null, rest: null, info: null }, ui.workout);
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
  const tabs = () => `<div class="seg wk-tabs"><button class="${U().tab === "habits" ? "on" : ""}" data-act="wkTab" data-t="habits">Hábitos</button><button class="${U().tab === "train" ? "on" : ""}" data-act="wkTab" data-t="train">Treino</button></div>`;
  const importCard = () => `<div class="wk-card wk-import"><h2>Importar cronograma de treino</h2>
   <p class="muted">Cole o treino da academia ou envie um PDF, texto ou foto da ficha. Eu separo os dias, os exercícios, as séries e o descanso, e busco uma imagem animada de cada exercício.</p>
   <textarea id="wkText" rows="10" placeholder="Ex.:&#10;Treino A - Peito e tríceps&#10;Supino reto 4x10&#10;Tríceps pulley 3x12 descanso 60s"></textarea>
   <div class="wk-actions"><label class="btn fpick">${ic("clip", 14)} Enviar PDF, texto ou foto<input type="file" accept=".txt,.md,.csv,.tsv,.pdf,image/*" hidden data-ch="wkFile"></label><span id="wkMsg" class="muted sm grow"></span><button class="btn primary" data-act="wkAnalyze">Analisar treino</button></div></div>`;
  function exHtml(x, d, e, dt) {
    const l = Workout.exLog(e, x), n = Math.min(l.sets || 0, x.sets), done = n >= x.sets, last = Workout.lastLoad(x, dt, d.id);
    const meta = [x.sets + " × " + x.reps, x.rest ? "descanso " + fmtRest(x.rest) : "", last ? "última vez: " + esc(last.load) + " kg" : ""].filter(Boolean).join(" · ");
    return `<div class="wk-ex ${done ? "done" : ""}"><button class="wk-thumb" data-act="wkInfo" data-id="${x.id}" aria-label="Ver como fazer ${esc(x.name)}">${thumb(x)}</button>
     <div class="wk-main"><div class="wk-t"><b>${esc(x.name)}</b>${done ? `<span class="wk-ok">${ic("check", 14)}</span>` : ""}</div>
      <div class="wk-s">${meta}${x.note ? ` · <i>${esc(x.note)}</i>` : ""}</div>
      <div class="wk-sets">${Array.from({ length: x.sets }, (_, i) => `<button class="wk-set ${i < n ? "on" : ""}" data-act="wkSet" data-id="${x.id}" data-i="${i}" aria-label="Série ${i + 1}">${i < n ? ic("check", 16) : i + 1}</button>`).join("")}</div>
      <div class="wk-row"><button class="btn ${done ? "" : "primary"} wk-next" data-act="wkNext" data-id="${x.id}" ${done ? "disabled" : ""}>${done ? "Concluído" : n ? "Série " + (n + 1) + " concluída" : "Série concluída"}</button><label class="wk-load"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="0" value="${esc(l.load || "")}" data-in="wkLoad" data-id="${x.id}" aria-label="Carga em kg"> kg</label></div></div></div>`;
  }
  function view() {
    const p = plan();
    if (!p) return importCard();
    const dt = date(), d = curDay(), e = Workout.entry(dt, d.id), pr = Workout.progress(d, e), hist = Workout.history(8), isToday = dt === todayStr();
    return `<div class="wk">
    <div class="wk-bar2"><div class="row" style="gap:6px"><button class="icon-btn" data-act="wkShift" data-n="-1" aria-label="Dia anterior">${ic("left")}</button><b class="wk-date">${isToday ? "Hoje" : esc(fmtDayL(dt))} <span class="muted sm">${fmtDay(dt)}</span></b><button class="icon-btn" data-act="wkShift" data-n="1" aria-label="Próximo dia">${ic("right")}</button>${isToday ? "" : `<button class="btn sm" data-act="wkToday">Hoje</button>`}</div>
     <select class="grow" data-ch="wkDay" aria-label="Treino do dia">${p.days.map((x) => `<option value="${x.id}" ${x.id === d.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select><button class="btn sm ghost" data-act="wkReplace">Trocar plano</button></div>
    <div class="wk-card wk-prog"><div class="wk-pct"><b>${pr.pct}%</b><span>${e && e.finished ? "treino finalizado" : "concluído"}</span></div><div class="grow"><div class="wk-bar"><i style="width:${pr.pct}%"></i></div>
      <div class="wk-sub">${pr.done} de ${pr.total} séries · ${pr.exLeft ? "faltam " + pr.exLeft + " exercício" + (pr.exLeft > 1 ? "s" : "") : "todos os exercícios feitos"}${pr.setsLeft ? " (" + pr.setsLeft + " série" + (pr.setsLeft > 1 ? "s" : "") + ")" : ""}</div>
      <div class="wk-actions">${pr.setsLeft ? `<button class="btn" data-act="wkAll">${ic("check", 15)} Completar treino inteiro</button>` : ""}${e && e.finished ? `<button class="btn" data-act="wkReopen">Reabrir treino</button>` : `<button class="btn primary" data-act="wkFinish" ${pr.done ? "" : "disabled"}>Finalizar treino</button>`}</div></div></div>
    ${restHtml()}
    <div class="wk-list">${d.exercises.map((x) => exHtml(x, d, e, dt)).join("")}</div>
    ${hist.length ? `<h3 class="wk-h3">Histórico</h3><div class="wk-hist">${hist.map((h) => `<button class="wk-h" data-act="wkOpen" data-k="${esc(h.k)}"><span class="wk-hd">${fmtDay(h.date)}</span><span class="grow ell">${esc(h.dayName)}</span><span class="muted sm">${h.finished ? (h.mins ? h.mins + " min · " : "") + "finalizado" : "incompleto"}</span><b>${h.pct}%</b></button>`).join("")}</div>` : ""}</div>`;
  }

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
  ACT.wkTab = (el) => { U().tab = el.dataset.t; render(); };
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
     <div class="wk-edit"><label>Séries<input type="number" id="wkEs" min="1" max="20" value="${x.sets}"></label><label>Repetições<input type="text" id="wkEr" value="${esc(x.reps)}"></label><label>Descanso (s)<input type="number" id="wkEd" min="0" max="600" step="5" value="${x.rest || ""}"></label></div>
     <details class="wk-det"><summary>Trocar imagem</summary><input type="search" class="wk-q" id="wkQ" placeholder="Buscar em português ou inglês (ex.: supino, squat)" data-in="wkSearch"><div id="wkRes" class="wk-res"></div></details>
     <div class="wk-actions"><button class="btn primary grow" data-act="wkSaveEx">Salvar</button></div></div>`);
    hydrate();
  };
  ACT.wkSaveEx = () => {
    const i = U().info;
    if (!i) return;
    Workout.updateEx(i.dayId, i.exId, { sets: document.getElementById("wkEs").value, reps: document.getElementById("wkEr").value || undefined, rest: document.getElementById("wkEd").value });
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

  return { view, tabs, hydrate, U };
})();

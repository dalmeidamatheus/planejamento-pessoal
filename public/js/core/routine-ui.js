"use strict";
/* ROTINA (hub) — tela compartilhada entre desktop e celular.
   Início: anel de progresso de HOJE + lista do dia de todas as rotinas + cartões das rotinas (filtro por grupo).
   Detalhe: cada rotina abre a própria página (hábito simples, meta com quantidade, treino, estudos…).
   Os tipos Treino e Estudos se registram em Routine.register (core/workout*.js e core/study*.js). */
Object.assign(I, { minus: '<path d="M5 12h14"/>', dots: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>' });
const RoutineUI = (() => {
  ui.routine = Object.assign({ open: null, group: "", ym: null, day: null }, ui.routine);
  const U = () => ui.routine, isM = () => typeof MV !== "undefined";
  const sheet = (html) => (isM() ? openLayer(html, { tall: true }) : modal(html));
  const closeAct = () => (isM() ? "layerClose" : "close");
  const dAttrs = (o) => Object.entries(o || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ");
  const MON = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  /* ---------- tipos básicos: hábito simples e meta com quantidade ---------- */
  const cnt = (h, d) => (h.counts && h.counts[d]) || 0;
  const goal = (h) => (h.target && +h.target.n) || 1;
  function setCount(h, d, n) {
    n = Math.max(0, Math.round(n));
    h.counts = h.counts || {};
    if (n) h.counts[d] = n; else delete h.counts[d];
    Routine.mark(h, d, n >= goal(h));
  }
  const basicSummary = (h) => { const s = Routine.streak(h); return { line: s ? s + (s > 1 ? " dias seguidos" : " dia seguido") : "Comece hoje", sub: Routine.adherence(h) + "% nos últimos 30 dias" }; };
  Routine.register("check", {
    label: "Hábito", icon: "check", desc: "Marcar o dia como feito (beber água, meditar, ler…)",
    defaults: () => ({}), summary: basicSummary,
    today: (h, d) => [{ key: h.id, label: h.name, done: !!(h.log && h.log[d]), act: "rtToggle", data: { id: h.id, d } }],
    isDone: (h, d) => !!(h.log && h.log[d]),
    page: (h) => basicPage(h)
  });
  Routine.register("count", {
    label: "Meta com quantidade", icon: "target", desc: "Contar até uma meta por dia (2 L de água, 20 páginas…)",
    defaults: () => ({ target: { n: 2, unit: "L" } }), summary: (h) => { const s = basicSummary(h), n = cnt(h, todayStr()); return { line: n + " de " + goal(h) + " " + ((h.target && h.target.unit) || "") + " hoje", sub: s.sub }; },
    today: (h, d) => [{ key: h.id, label: h.name, sub: (h.target && h.target.unit) || "", done: cnt(h, d) >= goal(h), act: "rtOpen", data: { id: h.id }, counter: { n: cnt(h, d), target: goal(h), unit: (h.target && h.target.unit) || "" } }],
    isDone: (h, d) => cnt(h, d) >= goal(h),
    page: (h) => basicPage(h)
  });

  /* ---------- peças visuais ---------- */
  const ring = (pct, size = 72) => { const r = size / 2 - 6, c = 2 * Math.PI * r; return `<svg class="rt-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ink)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${Math.round(size / 4.4)}" font-weight="600" fill="var(--ink)">${pct}%</text></svg>`; };
  const strip = (h, n = 14) => { const t = wd(todayStr()); return `<span class="rt-dots">${Array.from({ length: n }, (_, i) => { const k = ymd(addDays(t, i - (n - 1))); return `<i class="${!Routine.due(h, k) ? "off" : Routine.done(h, k) ? "on" : ""}" title="${fmtDay(k)}"></i>`; }).join("")}</span>`; };
  const typeIc = (h, s = 20) => ic(Routine.T(h).icon, s);

  function itemHtml(g, i) {
    const act = i.act && ACT[i.act] ? i.act : "rtOpen", data = i.act && ACT[i.act] ? i.data || {} : { id: g.h.id };
    const step = i.counter ? `<span class="rt-step"><button data-act="rtCount" data-id="${g.h.id}" data-d="${todayStr()}" data-n="-1" aria-label="Menos">${ic("minus", 14)}</button><b>${i.counter.n}/${i.counter.target}</b><button data-act="rtCount" data-id="${g.h.id}" data-d="${todayStr()}" data-n="1" aria-label="Mais">${ic("plus", 14)}</button></span>` : "";
    return `<div class="rt-it ${i.done ? "done" : ""}"><button class="rt-chk" data-act="${act}" ${dAttrs(data)} aria-label="${esc(i.label)}">${i.done ? ic("check", 14) : ""}</button><div class="rt-tx" data-act="rtOpen" data-id="${g.h.id}"><b>${esc(i.label)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ""}</div>${step}</div>`;
  }
  function todayCard() {
    const date = todayStr(), groups = Routine.today(date);
    let total = 0, dn = 0;
    groups.forEach((g) => g.items.forEach((i) => { total++; if (i.done) dn++; }));
    const pct = total ? Math.round(dn / total * 100) : 0, t = wd(date);
    return `<section class="card rt-today"><div class="rt-th">${ring(pct)}<div class="grow"><h2>Hoje</h2><div class="muted">${DSEML[t.getUTCDay()]}, ${t.getUTCDate()} de ${MON[t.getUTCMonth()]}</div><div class="rt-count">${total ? dn + " de " + total + (total > 1 ? " feitos" : " feito") : "Nada para hoje"}</div></div></div>
     ${groups.length ? `<div class="rt-list">${groups.map((g) => g.items.map((i) => itemHtml(g, i)).join("")).join("")}</div>` : `<div class="empty sm">Nenhuma rotina vale hoje.</div>`}</section>`;
  }
  function cardHtml(h) {
    const T = Routine.T(h), s = T.summary ? T.summary(h) : basicSummary(h), st = Routine.streak(h);
    return `<div class="rt-card" role="button" tabindex="0" data-act="rtOpen" data-id="${h.id}"><div class="rt-ic">${typeIc(h)}</div><div class="rt-bd"><div class="rt-nm"><b>${esc(h.name)}</b>${h.group ? `<span class="pill">${esc(h.group)}</span>` : ""}</div><div class="rt-sum">${esc(s.line || "")}</div>${s.sub ? `<div class="rt-sub">${esc(s.sub)}</div>` : ""}${s.pct != null ? `<div class="bar-t"><i style="width:${s.pct}%"></i></div>` : ""}</div><div class="rt-side">${strip(h)}<span class="rt-st">${st ? ic("habits", 12) + " " + st : ""}</span></div></div>`;
  }
  function home() {
    const L = Routine.list(), groups = [...new Set(L.map((h) => h.group).filter(Boolean))], g = groups.includes(U().group) ? U().group : "";
    const shown = L.filter((h) => !g || h.group === g);
    return `<div class="rt-top"><div class="grow"><h2 class="rt-title">Rotina</h2><div class="muted sm">Hábitos, treino e estudos num só lugar</div></div><button class="btn primary" data-act="rtNew">${ic("plus")}Nova rotina</button></div>
     ${L.length ? todayCard() : ""}
     ${L.length ? `<div class="rt-sec"><h3>Minhas rotinas</h3>${groups.length ? `<div class="seg rt-groups"><button class="${!g ? "on" : ""}" data-act="rtGroup" data-g="">Todas</button>${groups.map((x) => `<button class="${g === x ? "on" : ""}" data-act="rtGroup" data-g="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}</div><div class="rt-grid">${shown.map(cardHtml).join("")}</div>`
       : `<div class="card rt-empty"><h2>Monte sua rotina</h2><p class="muted">Escolha o que quer acompanhar. Cada tipo tem a própria página.</p><div class="rt-types">${typeCards()}</div></div>`}`;
  }

  /* ---------- detalhe ---------- */
  function detail(h) {
    const T = Routine.T(h), st = Routine.streak(h);
    return `<div class="rt-head"><button class="icon-btn" data-act="rtBack" aria-label="Voltar para Rotina">${ic("left", 20)}</button><div class="rt-ic big">${typeIc(h, 22)}</div><div class="grow rt-ht"><h2>${esc(h.name)}</h2><div class="muted sm">${esc(T.label)}${h.group ? " · " + esc(h.group) : ""}${st ? " · " + st + (st > 1 ? " dias seguidos" : " dia seguido") : ""}</div></div><button class="icon-btn" data-act="rtEdit" data-id="${h.id}" aria-label="Editar rotina" title="Editar rotina">${ic("edit", 18)}</button></div>
     <div class="rt-page">${T.page ? T.page(h) : ""}</div>`;
  }
  function stat(n, l) { return `<div class="rt-stat"><b>${n}</b><span>${l}</span></div>`; }
  function monthGrid(h) {
    const ym = U().ym || todayStr().slice(0, 7), [Y, M] = ym.split("-").map(Number), first = new Date(Date.UTC(Y, M - 1, 1)), days = new Date(Date.UTC(Y, M, 0)).getUTCDate(), pre = first.getUTCDay(), sel = U().day || todayStr(), tdy = todayStr();
    const cells = [];
    for (let i = 0; i < pre; i++) cells.push('<i class="rt-cell blank"></i>');
    for (let d = 1; d <= days; d++) {
      const k = ym + "-" + pad(d), on = Routine.done(h, k), du = Routine.due(h, k);
      cells.push(`<button class="rt-cell ${on ? "on" : ""} ${!du ? "off" : ""} ${k === sel ? "sel" : ""} ${k === tdy ? "today" : ""}" data-act="rtDay" data-d="${k}" aria-label="${fmtDay(k)}${on ? ", feito" : ""}">${d}</button>`);
    }
    return `<div class="rt-month"><div class="rt-mh"><button class="icon-btn" data-act="rtMonth" data-n="-1" aria-label="Mês anterior">${ic("left")}</button><b>${MON[M - 1]} ${Y}</b><button class="icon-btn" data-act="rtMonth" data-n="1" aria-label="Próximo mês">${ic("right")}</button></div><div class="rt-wk">${DSEM.map((x) => `<span>${x[0]}</span>`).join("")}</div><div class="rt-mg">${cells.join("")}</div></div>`;
  }
  function basicPage(h) {
    const sel = U().day || todayStr(), isCount = Routine.typeOf(h) === "count", on = Routine.done(h, sel);
    const act = isCount
      ? `<div class="rt-act"><div><b>${sel === todayStr() ? "Hoje" : fmtDayL(sel)}</b><div class="muted sm">${cnt(h, sel)} de ${goal(h)} ${esc((h.target && h.target.unit) || "")}</div></div><div class="rt-step big"><button data-act="rtCount" data-id="${h.id}" data-d="${sel}" data-n="-1" aria-label="Menos">${ic("minus", 18)}</button><b>${cnt(h, sel)}</b><button data-act="rtCount" data-id="${h.id}" data-d="${sel}" data-n="1" aria-label="Mais">${ic("plus", 18)}</button></div><button class="btn" data-act="rtCountFull" data-id="${h.id}" data-d="${sel}">Meta cumprida</button></div>`
      : `<div class="rt-act"><div><b>${sel === todayStr() ? "Hoje" : fmtDayL(sel)}</b><div class="muted sm">${on ? "Feito" : "Ainda não marcado"}</div></div><button class="btn ${on ? "" : "primary"} big" data-act="rtToggle" data-id="${h.id}" data-d="${sel}">${on ? "Desmarcar" : ic("check") + "Marcar como feito"}</button></div>`;
    return `<div class="rt-stats">${stat(Routine.streak(h), "sequência")}${stat(Routine.bestStreak(h), "melhor sequência")}${stat(Routine.adherence(h) + "%", "aderência (30 dias)")}${stat(Routine.totalDays(h), "dias feitos")}</div>${act}${monthGrid(h)}`;
  }

  /* ---------- criar e editar ---------- */
  const ORDER = ["check", "count", "workout", "study"];
  const typeList = () => [...ORDER.filter((t) => Routine.types[t]), ...Object.keys(Routine.types).filter((t) => !ORDER.includes(t))];
  const typeCards = () => typeList().map((t) => { const T = Routine.types[t]; return `<button class="rt-type" data-act="rtPick" data-t="${t}"><span class="rt-ic">${ic(T.icon, 22)}</span><span class="rt-tt"><b>${esc(T.label)}</b><small>${esc(T.desc || "")}</small></span>${ic("right", 16)}</button>`; }).join("");
  const dayChips = (sel) => `<div class="rt-days">${DSEM.map((x, i) => `<label class="rt-day"><input type="checkbox" name="days" value="${i}" ${sel.includes(i) ? "checked" : ""}><span>${x}</span></label>`).join("")}</div>`;
  const colorSel = (c) => `<div class="rt-colors">${Routine.COLORS.map((x) => `<label class="rt-color"><input type="radio" name="color" value="${x}" ${c === x ? "checked" : ""}><i style="background:${x}"></i></label>`).join("")}</div>`;
  function formHtml(h, type, isNew) {
    const gl = [...new Set(Routine.list().map((x) => x.group).filter(Boolean))];
    return `<form data-form="rtSave"><input type="hidden" name="id" value="${isNew ? "" : h.id}"><input type="hidden" name="type" value="${type}">
     <h2>${isNew ? "Nova rotina · " + esc(Routine.types[type].label) : "Editar rotina"}</h2>
     <label class="field"><span>Nome</span><input type="text" name="name" value="${esc(h.name || "")}" required placeholder="${type === "workout" ? "Treino" : type === "study" ? "Estudos" : "Ex.: Beber água"}"></label>
     <label class="field"><span>Grupo (opcional)</span><input type="text" name="group" value="${esc(h.group || "")}" list="rtGroups" placeholder="Ex.: Saúde, Estudo, Casa"><datalist id="rtGroups">${gl.map((x) => `<option value="${esc(x)}">`).join("")}</datalist></label>
     ${type === "count" ? `<div class="grid2"><label class="field"><span>Meta por dia</span><input type="number" name="tn" min="1" step="1" value="${(h.target && h.target.n) || 2}" required></label><label class="field"><span>Unidade</span><input type="text" name="tu" value="${esc((h.target && h.target.unit) || "")}" placeholder="L, páginas, copos…"></label></div>` : ""}
     <div class="field"><span>Dias da semana <small class="muted">(vazio = todos os dias)</small></span>${dayChips(h.days || [])}</div>
     <div class="field"><span>Cor</span>${colorSel(h.color || Routine.COLORS[0])}</div>
     <div class="foot">${isNew ? "" : `<button type="button" class="btn danger" data-act="rtDel" data-id="${h.id}">${ic("trash")}Excluir</button>`}<span class="grow"></span><button type="button" class="btn" data-act="${closeAct()}">Cancelar</button><button class="btn primary">${isNew ? "Criar" : "Salvar"}</button></div></form>`;
  }
  function save(f, fd) {
    const id = fd.get("id"), type = fd.get("type"), name = String(fd.get("name") || "").trim();
    if (!name) return;
    const days = fd.getAll("days").map(Number), o = { name, group: String(fd.get("group") || "").trim(), color: fd.get("color") || Routine.COLORS[0], days };
    if (type === "count") o.target = { n: Math.max(1, +fd.get("tn") || 1), unit: String(fd.get("tu") || "").trim() };
    let h;
    if (id) { h = Routine.get(id); Object.assign(h, o); }
    else { h = { id: uid(), log: {}, type, ...(Routine.types[type].defaults ? Routine.types[type].defaults() : {}), ...o }; S.habits.push(h); }
    saveData();
    closeModal();
    U().open = h.id;
    U().day = null; U().ym = null;
    render();
  }
  const saveData = () => window.save();
  const closeModal2 = () => (typeof closeModal === "function" ? closeModal() : 0);

  /* ---------- ações ---------- */
  ACT.rtOpen = (el) => { U().open = el.dataset.id; U().day = null; U().ym = null; render(); window.scrollTo && window.scrollTo(0, 0); const m = document.getElementById("main"); if (m) m.scrollTop = 0; };
  ACT.rtBack = () => { U().open = null; render(); };
  ACT.rtGroup = (el) => { U().group = el.dataset.g; render(); };
  ACT.rtToggle = (el) => { const h = Routine.get(el.dataset.id); if (!h) return; const d = el.dataset.d || todayStr(); Routine.mark(h, d, !h.log[d]); window.save(); render(); };
  ACT.rtCount = (el) => { const h = Routine.get(el.dataset.id); if (!h) return; const d = el.dataset.d || todayStr(); setCount(h, d, cnt(h, d) + +el.dataset.n); window.save(); render(); };
  ACT.rtCountFull = (el) => { const h = Routine.get(el.dataset.id); if (!h) return; setCount(h, el.dataset.d, goal(h)); window.save(); render(); };
  ACT.rtDay = (el) => { U().day = el.dataset.d; render(); };
  ACT.rtMonth = (el) => { const [Y, M] = (U().ym || todayStr().slice(0, 7)).split("-").map(Number), d = new Date(Date.UTC(Y, M - 1 + +el.dataset.n, 1)); U().ym = d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1); render(); };
  ACT.rtNew = () => sheet(`<h2>Nova rotina</h2><p class="muted sm" style="margin-bottom:12px">O que você quer acompanhar?</p><div class="rt-types">${typeCards()}</div><div class="foot"><button type="button" class="btn" data-act="${closeAct()}">Cancelar</button></div>`);
  ACT.rtPick = (el) => {
    const t = el.dataset.t;
    if (t === "workout") { const w = S.habits.find((x) => x.type === "workout"); if (w) { closeModal2(); toast("Você já tem uma rotina de treino"); U().open = w.id; render(); return; } }
    closeModal2();
    setTimeout(() => sheet(formHtml({ name: Routine.types[t].label === "Hábito" ? "" : Routine.types[t].label, color: Routine.COLORS[S.habits.length % Routine.COLORS.length] }, t, true)), 0);
  };
  ACT.rtEdit = (el) => { const h = Routine.get(el.dataset.id); if (h) sheet(formHtml(h, Routine.typeOf(h), false)); };
  ACT.rtDel = (el) => {
    const id = el.dataset.id, h = Routine.get(id), t = Routine.typeOf(h);
    const msg = t === "study" ? "Excluir esta rotina apaga também os projetos de estudo, editais e cronogramas dentro dela. Esta ação não pode ser desfeita." : t === "workout" ? "Excluir esta rotina remove o hábito do dia a dia. A ficha e o histórico de treinos continuam guardados." : "Excluir esta rotina e todo o histórico dela? Esta ação não pode ser desfeita.";
    const go2 = () => { S.habits = S.habits.filter((x) => x.id !== id); if (U().open === id) U().open = null; window.save(); closeModal2(); render(); };
    closeModal2();
    setTimeout(() => (isM() ? mConfirm(msg, "Excluir", go2, { title: "Excluir rotina?" }) : confirmAsk(msg, go2, { yes: "Excluir" })), 0);
  };
  SUBMIT.rtSave = save;

  /* ---------- integração ---------- */
  function migrate() {
    try { if (typeof Workout !== "undefined" && Workout.migrate) Workout.migrate(); } catch (e) { console.error(e); }
  }
  const view = () => { const h = U().open && Routine.get(U().open); if (U().open && !h) U().open = null; return h ? detail(h) : home(); };
  const hydrate = () => { const h = U().open && Routine.get(U().open); if (h) { const T = Routine.T(h); T.hydrate && T.hydrate(h); } };
  /** Cartão/seção "Rotina de hoje" para a página inicial (desktop e celular). */
  function homeItems() { return Routine.today(todayStr()); }
  /* Página inicial: itens de hoje de todas as rotinas (desktop = cartão, celular = seção). */
  function homeList() { const g = Routine.today(todayStr()); return g.length ? '<div class="rt-list">' + g.map((x) => x.items.map((i) => itemHtml(x, i)).join("")).join("") + "</div>" : ""; }
  function counts() { let t = 0, d = 0; Routine.today(todayStr()).forEach((g) => g.items.forEach((i) => { t++; if (i.done) d++; })); return { t, d }; }
  const homeCard = () => { const c = counts(); return '<div class="card"><div class="hd"><h2>Rotina de hoje</h2><button class="btn sm ghost" data-act="goRoutine">' + (c.t ? c.d + " de " + c.t : "Abrir") + "</button></div>" + (homeList() || '<div class="empty">Nenhuma rotina para hoje.<br><br><button class="btn sm" data-act="rtNewHome">' + ic("plus") + "Criar rotina</button></div>") + "</div>"; };
  const homeSection = () => { const c = counts(); return '<section class="msec"><div class="sh"><h3>Rotina de hoje</h3><a href="#/habits">' + (c.t ? c.d + " de " + c.t : "Abrir") + "</a></div>" + (homeList() || '<div class="empty">Nenhuma rotina para hoje</div>') + "</section>"; };
  ACT.goRoutine = () => { U().open = null; go("habits"); };
  ACT.rtNewHome = () => { U().open = null; go("habits"); setTimeout(() => ACT.rtNew(), 60); };
  return { view, hydrate, migrate, homeItems, itemHtml, ring, todayCard, homeCard, homeSection };
})();

"use strict";
/* ROTINA: o hub que organiza Hábitos, Treino e Estudos num só lugar.
   Cada "rotina" é um item de S.habits com um tipo:
     { id, name, color, log:{ 'YYYY-MM-DD': true }, type, group?, days?:[0-6], ... campos do tipo }
   Tipos (cada módulo se registra com Routine.register):
     check    hábito simples: marcar o dia                          (core/routine-ui.js)
     count    meta com quantidade: h.target={n,unit}, h.counts={data:n}  (core/routine-ui.js)
     workout  treino de academia: usa S.workout (core/workout*.js)
     study    estudos: h.study = { projects:[...] } (core/study*.js)
   Campos comuns: group (texto livre, ex.: "Saúde"), days (dias da semana em que vale; vazio = todos os dias).
   Contrato de um tipo (todas as funções são opcionais, exceto page):
     label, icon (nome de ícone de linha), desc          — texto/ícone no seletor "Nova rotina"
     defaults(): campos extras para uma rotina nova desse tipo
     summary(h): { line: "texto curto do cartão", sub?: "segunda linha", pct?: 0-100 }
     today(h, date): [ { key, label, sub?, done:bool, act?:"nomeDaAcaoACT", data?:{...}, counter?:{n,target,unit} } ]   — itens de "Hoje"
     isDone(h, date): bool                              — rotina cumprida no dia (para a sequência e o anel de progresso)
     page(h): HTML da página de detalhe (desktop e celular)
     hydrate(h): chamado depois que a página foi para a tela (imagens, timers…)
   Sem emojis: ícones de linha via ic()/mIc(). */
const Routine = (() => {
  const types = {};
  const register = (type, def) => { types[type] = Object.assign({ label: type, icon: "habits", desc: "" }, def); };
  const typeOf = (h) => (h && h.type) || "check";
  const T = (h) => types[typeOf(h)] || types.check;
  const list = () => S.habits;
  const get = (id) => S.habits.find((x) => x.id === id);
  /** A rotina vale nesse dia da semana? (h.days vazio = todos os dias) */
  const due = (h, date) => !h.days || !h.days.length || h.days.includes(wd(date).getUTCDay());
  const done = (h, date) => { const t = T(h); return t.isDone ? !!t.isDone(h, date) : !!(h.log && h.log[date]); };
  /** Sequência atual: dias seguidos cumpridos (dias em que a rotina não vale são pulados; hoje ainda aberto não quebra). */
  const streak = (h) => {
    let d = wd(todayStr()), n = 0;
    const t0 = ymd(d);
    for (let g = 0; g < 900; g++, d = addDays(d, -1)) {
      const k = ymd(d);
      if (!due(h, k)) continue;
      if (done(h, k)) n++;
      else if (k !== t0) break;
    }
    return n;
  };
  const bestStreak = (h) => {
    let best = 0, cur = 0, d = addDays(wd(todayStr()), -400);
    for (let g = 0; g <= 400; g++, d = addDays(d, 1)) {
      const k = ymd(d);
      if (!due(h, k)) continue;
      if (done(h, k)) { cur++; best = Math.max(best, cur); } else cur = 0;
    }
    return best;
  };
  const adherence = (h, n = 30) => {
    let c = 0, tot = 0;
    const t = wd(todayStr());
    for (let i = 0; i < n; i++) { const k = ymd(addDays(t, -i)); if (!due(h, k)) continue; tot++; if (done(h, k)) c++; }
    return tot ? Math.round((c / tot) * 100) : 0;
  };
  const totalDays = (h) => { let c = 0; const t = wd(todayStr()); for (let i = 0; i < 365; i++) if (done(h, ymd(addDays(t, -i)))) c++; return c; };
  const COLORS = ["#1d1c1a", "#2563eb", "#16a34a", "#f59e0b", "#8b5cf6", "#e5484d", "#06b6d4", "#64748b"];
  /** Marca/desmarca o dia de uma rotina (usado por Treino e Estudo para atualizar o hábito automaticamente). */
  function mark(h, date, on) { h.log = h.log || {}; if (on) h.log[date] = true; else delete h.log[date]; }
  /** Itens de hoje de todas as rotinas que valem hoje. */
  function today(date) {
    date = date || todayStr();
    return list().filter((h) => due(h, date)).map((h) => {
      const t = T(h);
      return { h, items: t.today ? t.today(h, date) : [{ key: h.id, label: h.name, done: !!(h.log && h.log[date]), act: "rtToggle", data: { id: h.id, d: date } }] };
    }).filter((x) => x.items.length);
  }
  return { types, register, T, typeOf, list, get, due, done, streak, bestStreak, adherence, totalDays, COLORS, mark, today };
})();

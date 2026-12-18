"use strict";
/* Estudos: dados e regras (sem tela). Uma rotina de estudos é um item de S.habits com type:"study" e
   h.study = { projects:[ Project ] }.  Project = {
     id, name, kind:"concurso|prova|curso|outro", date:"YYYY-MM-DD"|"" (data da prova), notes,
     files:[{id,name,type,size}],
     subjects:[{ id, name, topics:[{ id, t, done, note? }] }],
     schedule:[{ id, wd:0-6 (0=domingo), start:"HH:MM", min, subjectId|null, label }],
     log:{ "YYYY-MM-DD": { blocks:{ [blockId]:true }, min:number } } }
   log[dia].min é o contador único de minutos estudados no dia: botões +15/+30/+60, cronômetro e blocos marcados somam nele.
   IA (/api/study) é opcional; sem ela o edital é lido por regras locais. */
const Study = (() => {
  const KINDS = { concurso: "Concurso", prova: "Prova", curso: "Curso", outro: "Outro" };
  const ST = (h) => (h.study = h.study || { projects: [] });
  const projects = (h) => ST(h).projects;
  const proj = (h, id) => projects(h).find((p) => p.id === id);
  const newProject = (o) => ({ id: uid(), name: String(o.name || "Novo projeto").trim(), kind: KINDS[o.kind] ? o.kind : "outro", date: o.date || "", notes: o.notes || "", files: [], subjects: [], schedule: [], log: {} });
  const hm2min = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; };
  const min2hm = (n) => pad(Math.floor(n / 60) % 24) + ":" + pad(n % 60);
  const endOf = (b) => min2hm(hm2min(b.start) + (+b.min || 60));
  const fmtMin = (m) => { m = Math.round(m || 0); return m >= 60 ? Math.floor(m / 60) + "h" + (m % 60 ? pad(m % 60) : "") : m + " min"; };
  const wdOf = (date) => wd(date).getUTCDay();

  /* ---------- progresso ---------- */
  function stats(p) {
    let n = 0, d = 0;
    const subs = p.subjects.map((s) => { const t = s.topics.length, k = s.topics.filter((x) => x.done).length; n += t; d += k; return { id: s.id, n: t, d: k, pct: t ? Math.round((k / t) * 100) : 0 }; });
    return { n, d, pct: n ? Math.round((d / n) * 100) : 0, subs };
  }
  const daysLeft = (p) => (p.date ? Math.round((wd(p.date) - wd(todayStr())) / 864e5) : null);
  const countdown = (p) => { const d = daysLeft(p); return d === null ? "" : d > 1 ? "faltam " + d + " dias" : d === 1 ? "é amanhã" : d === 0 ? "é hoje" : "há " + -d + " dia" + (d < -1 ? "s" : ""); };

  /* ---------- cronograma e registro ---------- */
  const subjectName = (p, b) => { const s = b.subjectId && p.subjects.find((x) => x.id === b.subjectId); return s ? s.name : b.label || "Estudo livre"; };
  const blocksOn = (p, date) => p.schedule.filter((b) => b.wd === wdOf(date)).sort((a, b) => hm2min(a.start) - hm2min(b.start)).map((b) => ({ ...b, done: !!(p.log[date] && p.log[date].blocks && p.log[date].blocks[b.id]) }));
  const dayMin = (p, date) => (p.log[date] && p.log[date].min) || 0;
  const logOf = (p, date) => (p.log[date] = p.log[date] || { blocks: {}, min: 0 });
  /** Marca o hábito de estudos do dia se houve bloco feito ou minutos registrados. */
  function sync(h, date) {
    const on = projects(h).some((p) => { const l = p.log[date]; return l && (dayMin(p, date) > 0 || Object.values(l.blocks || {}).some(Boolean)); });
    Routine.mark(h, date, on);
  }
  function toggleBlock(h, p, b, date, on) {
    const l = logOf(p, date), was = !!l.blocks[b.id];
    if (on === undefined) on = !was;
    if (on === was) return;
    if (on) { l.blocks[b.id] = true; l.min = (l.min || 0) + (+b.min || 60); }
    else { delete l.blocks[b.id]; l.min = Math.max(0, (l.min || 0) - (+b.min || 60)); }
    sync(h, date);
  }
  function addMinutes(h, p, date, m) { const l = logOf(p, date); l.min = Math.max(0, (l.min || 0) + m); sync(h, date); }
  function week(p) {
    const t = wd(todayStr()), days = [];
    for (let i = 6; i >= 0; i--) { const d = ymd(addDays(t, -i)); days.push({ d, min: dayMin(p, d) }); }
    return { days, total: days.reduce((a, x) => a + x.min, 0) };
  }
  const nextBlock = (p) => {
    const now = wd(todayStr()), nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    for (let i = 0; i < 8; i++) {
      const d = ymd(addDays(now, i)), L = blocksOn(p, d).filter((b) => !b.done && (i > 0 || hm2min(b.start) + (+b.min || 60) > nowMin));
      if (L.length) return { date: d, block: L[0], days: i };
    }
    return null;
  };

  /* ---------- cronograma sugerido: rodízio, com mais tempo para quem tem mais tópicos pendentes ---------- */
  function generate(p, o) {
    const days = (o.days || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)), bm = Math.max(15, +o.block || 60), perDay = Math.max(1, Math.floor(((+o.hours || 2) * 60) / bm));
    const subs = p.subjects.length ? p.subjects.map((s) => ({ id: s.id, w: Math.max(1, s.topics.filter((t) => !t.done).length) })) : [{ id: null, w: 1 }];
    const total = days.length * perDay, sum = subs.reduce((a, x) => a + x.w, 0);
    let quota = subs.map((s) => ({ id: s.id, q: Math.max(total >= subs.length ? 1 : 0, Math.round((s.w / sum) * total)) }));
    let left = quota.reduce((a, x) => a + x.q, 0);
    while (left > total) { const m = quota.filter((x) => x.q > 1).sort((a, b) => b.q - a.q)[0]; if (!m) break; m.q--; left--; }
    while (left < total) { const m = quota.slice().sort((a, b) => b.q / (subs.find((s) => s.id === b.id).w) - a.q / (subs.find((s) => s.id === a.id).w))[0]; const t = quota.find((x) => x.id === subs.slice().sort((a, b) => b.w / (quota.find((q) => q.id === b.id).q + 1) - a.w / (quota.find((q) => q.id === a.id).q + 1))[0].id); (t || m).q++; left++; }
    const seq = [];
    const rem = quota.map((x) => ({ ...x }));
    for (let i = 0; i < total; i++) {
      const prev = seq[seq.length - 1], pick = rem.filter((x) => x.q > 0).sort((a, b) => b.q - a.q || (a.id === prev ? 1 : -1))[0];
      if (!pick) break;
      const alt = rem.filter((x) => x.q > 0 && x.id !== prev).sort((a, b) => b.q - a.q)[0];
      const c = pick.id === prev && alt ? alt : pick;
      c.q--; seq.push(c.id);
    }
    const out = [];
    let k = 0;
    days.forEach((w) => { for (let i = 0; i < perDay; i++) out.push({ id: uid(), wd: w, start: min2hm(hm2min(o.start || "19:00") + i * bm), min: bm, subjectId: seq[k++] || null, label: "" }); });
    return out;
  }

  /* ---------- leitor local de edital / ementa ---------- */
  const letters = (s) => s.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const isUpper = (s) => { const l = letters(s); return l.length >= 4 && letters(s.replace(/[a-zà-ÿ]/g, "")).length >= l.length * 0.85; };
  function parseLocal(text) {
    const subjects = [];
    let cur = null;
    const subj = (name) => { name = name.replace(/\s+/g, " ").replace(/[:：.\-–]+$/, "").trim(); if (!name) return; cur = { id: uid(), name: name.length > 90 ? name.slice(0, 88) + "…" : name, topics: [] }; subjects.push(cur); };
    const topic = (t) => { t = t.replace(/\s+/g, " ").trim(); if (t.length < 3) return; if (!cur) subj("Conteúdo"); cur.topics.push({ id: uid(), t: t.length > 220 ? t.slice(0, 218) + "…" : t, done: false }); };
    const lines = String(text || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\u00a0/g, " ").trim()).filter(Boolean);
    for (const raw of lines) {
      let m;
      if ((m = /^(?:mat[eé]ria|disciplina|m[oó]dulo|unidade|conte[uú]do)\s*(?:n[º°o.]*\s*)?\d*\s*[:\-–.]\s*(.+)$/i.exec(raw))) { subj(m[1]); continue; }
      if ((m = /^(?:\d{1,2}\s*[.)\-–]\s*|[IVX]{1,5}\s*[.)\-–]\s+)(.+)$/.exec(raw)) && (isUpper(m[1]) || (/:$/.test(raw) && raw.length < 80))) { subj(m[1]); continue; }
      if (isUpper(raw) && raw.length < 110) { subj(raw); continue; }
      if (/^[^\s].{2,70}:$/.test(raw) && !cur) { subj(raw); continue; }
      if (/^[^\s].{2,70}:$/.test(raw) && cur && cur.topics.length && /^[A-ZÀ-Ý]/.test(raw) && raw.split(" ").length <= 6 && !/^\d/.test(raw)) { subj(raw); continue; }
      let t = raw.replace(/^[\s*•·▪\-–—>]+/, "").replace(/^(?:\d{1,2}(?:\.\d{1,2}){0,3}[.)]?\s+|[a-z]\)\s+|[IVX]{1,5}\s*[-–.)]\s+)/i, "").trim();
      if (!t) continue;
      const parts = t.split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
      if (parts.length > 1) { parts.forEach(topic); continue; }
      const prev = cur && cur.topics[cur.topics.length - 1];
      if (prev && /^[a-zà-ÿ]/.test(raw) && !/[.;:!?]$/.test(prev.t)) { prev.t += " " + t; continue; }
      topic(t);
    }
    return subjects.filter((s) => s.topics.length || subjects.length === 1);
  }

  /* ---------- importar (IA opcional, com reserva local) ---------- */
  async function api(body) {
    const tk = typeof sb !== "undefined" && sb ? ((await sb.auth.getSession()).data.session || {}).access_token : "";
    const r = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json", ...(tk ? { Authorization: "Bearer " + tk } : {}) }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
  const normSubjects = (arr) => (arr || []).map((s) => ({ id: uid(), name: String(s.name || "Matéria").slice(0, 90), topics: (s.topics || []).map((t) => ({ id: uid(), t: String(typeof t === "string" ? t : t.t || "").slice(0, 220), done: false })).filter((t) => t.t.trim()) })).filter((s) => s.topics.length || (arr || []).length === 1);
  async function importText(text) {
    text = String(text || "").trim();
    if (text.length < 20) throw new Error("Texto muito curto");
    try {
      const r = await api({ action: "parse", text: text.slice(0, 40000) });
      const s = normSubjects(r.subjects);
      if (s.length) return { subjects: s, source: "ai", provider: r.provider };
    } catch {}
    return { subjects: parseLocal(text), source: "local" };
  }

  function summary(h) {
    const L = projects(h);
    if (!L.length) return { line: "Nenhum projeto ainda", sub: "Edital, cronograma e progresso" };
    const all = L.reduce((a, p) => { const s = stats(p); return { n: a.n + s.n, d: a.d + s.d }; }, { n: 0, d: 0 });
    const next = L.map((p) => ({ p, d: daysLeft(p) })).filter((x) => x.d !== null && x.d >= 0).sort((a, b) => a.d - b.d)[0];
    return { line: L.length + (L.length > 1 ? " projetos" : " projeto") + (all.n ? " · " + Math.round((all.d / all.n) * 100) + "% do conteúdo" : ""), sub: next ? next.p.name + " " + countdown(next.p) : "", pct: all.n ? Math.round((all.d / all.n) * 100) : undefined };
  }
  const isDone = (h, date) => projects(h).some((p) => { const l = p.log[date]; return l && (dayMin(p, date) > 0 || Object.values(l.blocks || {}).some(Boolean)); });
  function today(h, date) {
    const out = [];
    projects(h).forEach((p) => blocksOn(p, date).forEach((b) => out.push({ key: p.id + ":" + b.id, label: subjectName(p, b) + " · " + b.start + "–" + endOf(b), sub: p.name, done: b.done, act: "stBlock", data: { h: h.id, p: p.id, b: b.id, d: date } })));
    return out;
  }
  return { KINDS, ST, projects, proj, newProject, hm2min, min2hm, endOf, fmtMin, wdOf, stats, daysLeft, countdown, subjectName, blocksOn, dayMin, logOf, sync, toggleBlock, addMinutes, week, nextBlock, generate, parseLocal, importText, summary, isDone, today };
})();

"use strict";
/* Treino de academia (sem tela): importa o cronograma, acha a imagem/animação de cada exercício e controla o treino do dia.
   S.workout = { plan, log }
   plan = { name, created, days:[{ id, name, weekday (0-6|null), exercises:[{ id, name, sets, reps, rest (s|null), note, exKey|null }] }] }
   log["YYYY-MM-DD:<idDia>"] = { date, dayId, ex:{ <idExercício>:{ sets (feitas), load (kg, texto), done } }, t0, finished, ts }
   Imagens: free-exercise-db (domínio público), 2 quadros por exercício, alternados para virar animação.
   IA (/api/workout) é opcional; sem ela, um leitor local entende "Treino A", "Segunda-feira" e linhas como "Supino reto 4x10". */
const Workout = (() => {
  const W = () => S.workout || (S.workout = { plan: null, log: {} });
  const DB_URL = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json";
  const IMG = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/";
  const WEEK = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };

  /* ---------- leitor local do cronograma ---------- */
  const SETS_RE = /(\d{1,2})\s*(?:x|×|s[eé]ries?\s*(?:de|x)?|sets?\s*(?:of|x)?)\s*(\d{1,3}(?:\s*(?:-|–|a|à)\s*\d{1,3})?)(?:\s*(?:repeti[cç][oõ]es|reps?|rep\.?))?/i;
  const toSec = (n, u) => { n = +n; u = (u || "s").toLowerCase(); return /^(m|min|')/.test(u) ? n * 60 : n; };
  function restOf(s) {
    let m = s.match(/(?:descanso|desc\.?|rest|intervalo|int\.?)\s*[:\-]?\s*(\d{1,3})\s*(min(?:utos?)?|m|seg(?:undos?)?|s|'|")?/i);
    if (m) return toSec(m[1], m[2] || (+m[1] <= 5 ? "min" : "s"));
    m = s.match(/\b(\d{1,3})\s*(seg(?:undos?)?|s|min(?:utos?)?)\b(?!\s*(?:de|x))/i);
    return m ? toSec(m[1], m[2]) : null;
  }
  const cleanName = (s) => s.replace(/^[\s*•\-–·>]+/, "").replace(/^\d{1,2}\s*[.)]\s+/, "").replace(/\s*[-–:|]+\s*$/, "").replace(/\s+/g, " ").trim();
  function parseLocal(text) {
    const days = [];
    let cur = null;
    const startDay = (name, weekday) => { cur = { id: "d" + (days.length + 1), name: name || "Treino " + String.fromCharCode(65 + days.length), weekday: weekday ?? null, exercises: [] }; days.push(cur); };
    const addEx = (e) => { if (!cur) startDay(); cur.exercises.push({ id: "e" + uid(), name: e.name, sets: e.sets || 3, reps: String(e.reps || "10-12").replace(/\s+/g, ""), rest: e.rest ?? null, note: e.note || "", exKey: null }); };
    for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const body = line.replace(/^[\s*•\-–·>]+/, "").trim(), nb = norm(body);
      // linha de tabela: Exercício | Séries | Reps | Descanso
      const cells = (raw.includes("\t") ? raw.split("\t") : raw.includes("|") ? raw.split("|") : []).map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 3 && !/^(exerc|nome)/.test(norm(cells[0]))) {
        const sets = cells[1].match(/^\d{1,2}$/), reps = cells[2].match(/^\d{1,3}(?:\s*(?:-|–|a)\s*\d{1,3})?$/);
        if (sets && reps) { addEx({ name: cleanName(cells[0]), sets: +cells[1], reps: cells[2], rest: cells[3] ? restOf(/\d/.test(cells[3]) && !/[a-z]/i.test(cells[3]) ? "descanso " + cells[3] + "s" : "descanso " + cells[3]) : null, note: cells.slice(4).join(" ") }); continue; }
      }
      if (cells.length >= 3 && /^(exerc|nome)/.test(norm(cells[0]))) continue;
      const sm = body.match(SETS_RE);
      if (!sm) {
        // cabeçalhos de dia
        let m;
        if ((m = nb.match(/^(treino|dia|day)\s*([a-z]|\d{1,2})\b\s*[-–:)]*\s*(.*)$/))) { const rest = body.replace(/^\S+\s+\S+\s*[-–:)]*\s*/, "").trim(); startDay("Treino " + m[2].toUpperCase() + (rest ? " — " + rest : "")); continue; }
        if ((m = nb.match(/^(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-?\s*feira)?\b\s*[-–:)]*\s*(.*)$/))) { const rest = body.replace(/^\S+(?:-feira)?\s*(?:feira)?\s*[-–:)]*\s*/i, "").trim(); const wn = body.split(/[\s:–-]/)[0]; startDay(wn[0].toUpperCase() + wn.slice(1).toLowerCase() + (rest ? " — " + rest : ""), WEEK[m[1]]); continue; }
        if ((m = nb.match(/^([a-f])\s*[-–:)]\s*(.+)$/)) && body.length < 60) { startDay("Treino " + m[1].toUpperCase() + " — " + body.replace(/^[a-fA-F]\s*[-–:)]\s*/, "")); continue; }
        if (body.length < 55 && (/[:：]\s*$/.test(body) || (body === body.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(body)))) { startDay(cleanName(body.replace(/[:：]\s*$/, ""))); continue; }
        if (cur && body.length >= 3 && body.length < 60 && /^[a-zà-ÿ]/i.test(body) && !/[.!?]$/.test(body)) addEx({ name: cleanName(body) });
        continue;
      }
      const name = cleanName(body.slice(0, sm.index)) || cleanName(body.slice(sm.index + sm[0].length));
      if (!name || name.length < 2) continue;
      let after = body.slice(sm.index + sm[0].length), reps = sm[2];
      const du = after.match(/^\s*(min|seg|s)\b/i); // "3x1min" (prancha): a repetição é um tempo
      if (du) { reps += du[1].toLowerCase().startsWith("m") ? "min" : "s"; after = after.slice(du[0].length); }
      const note = (after.match(/\(([^)]{2,60})\)/) || [])[1] || "";
      addEx({ name, sets: +sm[1], reps, rest: restOf(after) ?? restOf(body.slice(0, sm.index)), note });
    }
    return { name: "Meu treino", days: days.filter((d) => d.exercises.length) };
  }
  const planOk = (p) => !!(p && Array.isArray(p.days) && p.days.length && p.days.some((d) => d.exercises && d.exercises.length));
  function normPlan(p) {
    const days = (p.days || []).filter((d) => d && (d.exercises || []).length).map((d, i) => ({
      id: d.id || "d" + (i + 1), name: String(d.name || "Treino " + String.fromCharCode(65 + i)).slice(0, 60), weekday: Number.isInteger(d.weekday) && d.weekday >= 0 && d.weekday <= 6 ? d.weekday : null,
      exercises: d.exercises.map((e) => ({ id: e.id || "e" + uid(), name: String(e.name || "").slice(0, 80), sets: Math.min(20, Math.max(1, parseInt(e.sets, 10) || 3)), reps: String(e.reps || "10").replace(/\s+/g, "").slice(0, 12), rest: e.rest ? Math.min(600, Math.round(+e.rest)) || null : null, note: String(e.note || "").slice(0, 120), exKey: e.exKey || null })).filter((e) => e.name)
    }));
    return { name: String(p.name || "Meu treino").slice(0, 60), days };
  }
  async function api(body) {
    const tk = typeof sb !== "undefined" && sb ? ((await sb.auth.getSession()).data.session || {}).access_token : "";
    const r = await fetch("/api/workout", { method: "POST", headers: { "Content-Type": "application/json", ...(tk ? { Authorization: "Bearer " + tk } : {}) }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
  /** Texto do cronograma -> plano. IA (se houver) com reserva no leitor local. */
  async function importText(text) {
    text = String(text || "").trim();
    if (text.length < 15) throw new Error("Texto muito curto");
    try { const r = await api({ action: "parse", text: text.slice(0, 30000) }); if (planOk(r.plan)) return { plan: normPlan(r.plan), source: "ai", provider: r.provider }; } catch {}
    const p = parseLocal(text);
    return { plan: normPlan(p), source: "local", ok: planOk(p) };
  }
  function setPlan(plan) { W().plan = { ...plan, created: Date.now() }; save(); }

  /* ---------- base de exercícios (imagens) ---------- */
  const MUSCLE_PT = { abdominals: "Abdômen", abductors: "Abdutores", adductors: "Adutores", biceps: "Bíceps", calves: "Panturrilha", chest: "Peito", forearms: "Antebraço", glutes: "Glúteos", hamstrings: "Posterior de coxa", lats: "Dorsais", "lower back": "Lombar", "middle back": "Costas (meio)", neck: "Pescoço", quadriceps: "Quadríceps", shoulders: "Ombros", traps: "Trapézio", triceps: "Tríceps" };
  const DICT = `supino inclinado com halter|supino inclinado halter=>incline dumbbell press
supino inclinado=>barbell incline bench press medium grip
supino declinado=>decline barbell bench press
supino com halter|supino halter|supino reto com halter=>dumbbell bench press
supino maquina|supino articulado|chest press=>leverage chest press
supino reto|supino=>barbell bench press medium grip
crucifixo inclinado=>incline dumbbell flyes
peck deck|pec deck|voador|crucifixo maquina=>butterfly
crucifixo inverso|voador inverso|posterior de ombro=>reverse flyes
crucifixo=>dumbbell flyes
crossover|cross over|cruzamento|crucifixo polia=>cable crossover
flexao de braco|flexao|push up|apoio=>pushups
agachamento smith=>smith machine squat
agachamento bulgaro|bulgaro=>split squat with dumbbells
agachamento hack|hack=>hack squat
agachamento frontal=>front barbell squat
agachamento sumo=>plie dumbbell squat
agachamento livre|agachamento com barra|agachamento=>barbell squat
leg press=>leg press
cadeira extensora|extensora=>leg extensions
mesa flexora|flexora deitada=>lying leg curls
cadeira flexora|flexora sentada|flexora=>seated leg curl
stiff=>stiff-legged barbell deadlift
levantamento terra romeno|terra romeno=>romanian deadlift
levantamento terra sumo=>sumo deadlift
levantamento terra|terra=>barbell deadlift
afundo|avanco|passada=>dumbbell lunges
elevacao pelvica|hip thrust|ponte de gluteo=>barbell hip thrust
gluteo na polia|coice na polia|gluteo coice|kickback de gluteo=>glute kickback
cadeira abdutora|abdutora=>thigh abductor
cadeira adutora|adutora=>thigh adductor
panturrilha sentado|panturrilha sentada=>seated calf raise
panturrilha em pe|panturrilha=>standing calf raises
puxada atras=>wide-grip lat pulldown
puxada triangulo|puxada supinada|puxada fechada=>close-grip front lat pulldown
puxada frontal|puxada na frente|puxada alta|pulldown|puxador=>wide-grip lat pulldown
barra fixa|pull up|pullup=>pullups
remada curvada|remada com barra=>bent over barbell row
remada baixa|remada sentada|remada na polia|remada polia=>seated cable rows
remada unilateral|serrote|remada com halter=>one-arm dumbbell row
remada cavalinho|remada t=>t-bar row with handle
remada=>seated cable rows
pullover na polia|pulldown braco reto|pullover polia=>straight-arm pulldown
pullover=>bent-arm dumbbell pullover
face pull|puxada de corda=>face pull
desenvolvimento arnold|arnold=>arnold dumbbell press
desenvolvimento com halter|desenvolvimento halter=>dumbbell shoulder press
desenvolvimento maquina=>machine shoulder (military) press
desenvolvimento|militar=>barbell shoulder press
elevacao lateral=>side lateral raise
elevacao frontal=>front dumbbell raise
encolhimento com halter=>dumbbell shrug
encolhimento=>barbell shrug
rosca martelo=>hammer curls
rosca scott|scott=>preacher curl
rosca concentrada=>concentration curls
rosca inversa=>reverse barbell curl
rosca alternada=>dumbbell alternate bicep curl
rosca na polia|rosca polia=>standing biceps cable curl
rosca direta|rosca com barra|rosca=>barbell curl
triceps corda=>triceps pushdown - rope attachment
triceps pulley|triceps polia|pulley=>triceps pushdown
triceps testa=>ez-bar skullcrusher
triceps frances=>standing dumbbell triceps extension
triceps coice=>tricep dumbbell kickback
triceps banco=>bench dips
triceps mergulho|mergulho|paralelas|dips=>dips - triceps version
triceps=>triceps pushdown
abdominal infra|elevacao de pernas|infra=>flat bench lying leg raise
abdominal obliquo|obliquo=>oblique crunches
abdominal bicicleta|bicicleta=>air bike
abdominal remador|remador=>sit-up
abdominal supra|abdominal|crunch=>crunches
prancha lateral=>side bridge
prancha=>plank
hiperextensao|extensao lombar|cadeira romana=>hyperextensions (back extensions)
good morning|bom dia=>good morning
agachamento com salto|salto=>freehand jump squat
burpee=>burpee`;
  const dict = DICT.split("\n").map((l) => { const [a, q] = l.split("=>"); return { pt: a.split("|").map((x) => x.trim()), q: q.trim() }; });
  const EQUIP = [[/halter|haltere/, "dumbbell"], [/\bbarra\b|barbell/, "barbell"], [/polia|cabo|pulley|corda|crossover/, "cable"], [/maquina|smith|hammer|articulad/, "machine"], [/kettlebell/, "kettlebells"], [/peso do corpo|livre sem/, "body only"]];
  const wordsOf = (s) => norm(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  function queryFor(namePt) {
    const n = " " + wordsOf(namePt).join(" ") + " ";
    let best = null, len = 0;
    dict.forEach((d) => d.pt.forEach((p) => { if (p.length > len && n.includes(" " + wordsOf(p).join(" "))) { best = d; len = p.length; } }));
    const eq = (EQUIP.find(([r]) => r.test(norm(namePt))) || [])[1];
    return { q: best ? best.q : null, equip: eq || null };
  }
  function score(ex, qw, qnorm, equip) {
    const nt = wordsOf(ex.name), hit = qw.filter((w) => nt.includes(w)).length;
    let s = hit * 10 - (qw.length - hit) * 7 - Math.max(0, nt.length - hit) * 1.4;
    if (nt.join(" ") === qnorm) s += 20;
    if (equip) s += ex.equipment === equip ? 4 : -1.5;
    return s;
  }
  function rank(index, queryEn, equip, n = 1) {
    const qw = wordsOf(queryEn), qn = qw.join(" ");
    return index.map((e) => ({ e, s: score(e, qw, qn, equip) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.e);
  }
  /** Melhor exercício do banco para um nome em português (ou null). */
  function matchOne(index, namePt) {
    const { q, equip } = queryFor(namePt);
    if (q) { const r = rank(index, q, equip, 1)[0]; if (r) return r; }
    const nw = wordsOf(namePt);
    const direct = index.find((e) => wordsOf(e.name).join(" ") === nw.join(" "));
    return direct || null;
  }
  /** Busca livre (português ou inglês) para o botão "Trocar imagem". */
  function search(index, term, n = 12) {
    const t = String(term || "").trim();
    if (!t) return [];
    const { q, equip } = queryFor(t), out = [];
    const add = (arr) => arr.forEach((e) => { if (!out.includes(e)) out.push(e); });
    if (q) add(rank(index, q, equip, n));
    const PTW = { biceps: "biceps", triceps: "triceps", peito: "chest", costas: "lats", dorsal: "lats", ombro: "shoulders", perna: "quadriceps", coxa: "quadriceps", gluteo: "glutes", gluteos: "glutes", abdomen: "abdominals", panturrilha: "calves", halter: "dumbbell", halteres: "dumbbell", barra: "barbell", polia: "cable", cabo: "cable", maquina: "machine", livre: "body only", trapezio: "traps", antebraco: "forearms", lombar: "lower back" };
    const tw = wordsOf(t).map((w) => PTW[w] || w);
    add(index.filter((e) => { const hay = wordsOf(e.name).join(" ") + " " + (e.primaryMuscles || []).join(" ") + " " + (e.equipment || ""); return tw.every((w) => hay.includes(w)); }).slice(0, n));
    return out.slice(0, n);
  }
  let idx = null, idxP = null;
  const idb = () => new Promise((ok, no) => { try { const r = indexedDB.open("norte-workout", 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  const idbGet = async (k) => { try { const d = await idb(); return await new Promise((ok) => { const q = d.transaction("k").objectStore("k").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch { return null; } };
  const idbPut = async (k, v) => { try { const d = await idb(); d.transaction("k", "readwrite").objectStore("k").put(v, k); } catch {} };
  /** Carrega o índice de exercícios (cache no IndexedDB). Devolve [] se estiver offline e sem cache. */
  function loadIndex() {
    if (idx) return Promise.resolve(idx);
    return idxP || (idxP = (async () => {
      const c = await idbGet("idx");
      if (c && c.length) return (idx = c);
      try {
        const r = await fetch(DB_URL);
        if (!r.ok) throw new Error(r.status);
        idx = (await r.json()).map((e) => ({ id: e.id, name: e.name, equipment: e.equipment, primaryMuscles: e.primaryMuscles || [], instructions: e.instructions || [], images: e.images || [], category: e.category }));
        idbPut("idx", idx);
        return idx;
      } catch { idxP = null; return []; }
    })());
  }
  const byKey = (k) => (idx || []).find((e) => e.id === k) || null;
  const imgUrl = (ex, i) => (ex && ex.images && ex.images.length ? IMG + ex.images[Math.min(i, ex.images.length - 1)] : "");
  /** Procura a imagem de cada exercício sem exKey e grava a escolha (roda em segundo plano). Devolve true se algo mudou. */
  async function autoMatch() {
    const p = W().plan;
    if (!p) return false;
    const todo = p.days.flatMap((d) => d.exercises).filter((e) => !e.exKey && !e.noImg);
    if (!todo.length) return false;
    const index = await loadIndex();
    if (!index.length) return false;
    let ch = false;
    todo.forEach((e) => { const m = matchOne(index, e.name); if (m) { e.exKey = m.id; ch = true; } else e.noImg = true; });
    if (ch) save();
    return ch;
  }

  /* ---------- treino do dia ---------- */
  const key = (date, dayId) => date + ":" + dayId;
  const dayOf = (id) => ((W().plan || {}).days || []).find((d) => d.id === id) || null;
  /** Dia sugerido: o do dia da semana (se o plano tiver) ou o próximo da rotação depois do último treino. */
  function defaultDay(date) {
    const p = W().plan;
    if (!p || !p.days.length) return null;
    const same = Object.values(W().log).filter((l) => l.date === date && dayOf(l.dayId)).sort((a, b) => b.ts - a.ts)[0]; // já treinou hoje: continua nesse dia
    if (same) return same.dayId;
    const wdn = wd(date).getUTCDay(), byWeek = p.days.find((d) => d.weekday === wdn);
    if (byWeek) return byWeek.id;
    if (p.days.some((d) => d.weekday !== null)) { // hoje não tem treino marcado: mostra o próximo dia de treino da semana
      const up = p.days.filter((d) => d.weekday !== null).sort((a, b) => ((a.weekday - wdn + 7) % 7) - ((b.weekday - wdn + 7) % 7));
      return up[0].id;
    }
    const last = Object.values(W().log).filter((l) => l.date <= date && l.finished).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const i = last ? p.days.findIndex((d) => d.id === last.dayId) : -1;
    return p.days[(i + 1) % p.days.length].id;
  }
  const entry = (date, dayId, create) => {
    const k = key(date, dayId);
    if (!W().log[k] && create) W().log[k] = { date, dayId, ex: {}, t0: Date.now(), finished: false, ts: Date.now() };
    return W().log[k] || null;
  };
  const exLog = (e, ex) => (e && e.ex[ex.id]) || { sets: 0, load: "", done: false };
  function progress(day, e) {
    let total = 0, done = 0, exDone = 0;
    day.exercises.forEach((x) => { const s = Math.min(x.sets, exLog(e, x).sets || 0); total += x.sets; done += s; if (s >= x.sets) exDone++; });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0, exTotal: day.exercises.length, exDone, exLeft: day.exercises.length - exDone, setsLeft: total - done };
  }
  /* Hábito "Academia": ao completar/finalizar o treino marca o hábito do dia (cria se não existir); ao desfazer, remove só o que o treino marcou. */
  const HABIT_WORDS = ["academia", "treino", "musculacao", "gym"];
  /** A rotina (hábito) do tipo "workout". Ordem: a escolhida no hub; qualquer rotina workout; um hábito simples já existente chamado academia/treino/musculação/gym (vira rotina de treino — é ATUALIZADO, não duplicado); senão cria "Treino". */
  function habit(create = true) {
    let h = (W().habitId && S.habits.find((x) => x.id === W().habitId)) || S.habits.find((x) => x.type === "workout");
    if (!h) h = S.habits.find((x) => (!x.type || x.type === "check") && HABIT_WORDS.some((w) => norm(x.name).includes(w)));
    if (h && h.type !== "workout") h.type = "workout";
    if (!h && create) { h = { id: uid(), name: "Treino", color: "#1d1c1a", log: {}, type: "workout" }; S.habits.push(h); }
    if (h) { W().habitId = h.id; h.log = h.log || {}; }
    return h || null;
  }
  /** Migração: se já existe plano de treino, garante a rotina do tipo workout (aproveitando o hábito "academia" do usuário). */
  function migrate() { if (W().plan) { habit(true); save(); } }
  const setDay = (h, date, on) => { if (typeof Routine !== "undefined") Routine.mark(h, date, on); else if (on) h.log[date] = true; else delete h.log[date]; };
  function markHabit(e) {
    if (!e || e.habitMarked) return false;
    const h = habit(true);
    if (h.log[e.date]) return false; // já estava marcado por outro lado: não é do treino, então não desfazemos depois
    setDay(h, e.date, true);
    e.habitMarked = true;
    if (typeof toast === "function") toast("Hábito " + h.name + " marcado");
    return true;
  }
  function unmarkHabit(e) {
    if (!e || !e.habitMarked) return false;
    const h = habit(false);
    if (h) setDay(h, e.date, false);
    e.habitMarked = false;
    return true;
  }
  function syncHabit(e) {
    const d = e && dayOf(e.dayId);
    if (!d) return;
    if (progress(d, e).pct >= 100) markHabit(e); else if (e.habitMarked) unmarkHabit(e);
  }
  function setSets(date, dayId, ex, n) {
    const e = entry(date, dayId, true), l = (e.ex[ex.id] = e.ex[ex.id] || { sets: 0, load: "", done: false });
    l.sets = Math.max(0, Math.min(ex.sets, n));
    l.done = l.sets >= ex.sets;
    e.finished = false; e.ts = Date.now();
    syncHabit(e);
    save();
    return l;
  }
  /** Toque na série i (0-based): marca até ela; tocar na última marcada desmarca. */
  function tapSet(date, dayId, ex, i) { const cur = exLog(entry(date, dayId), ex).sets || 0; return setSets(date, dayId, ex, cur === i + 1 ? i : i + 1); }
  const addSet = (date, dayId, ex) => setSets(date, dayId, ex, (exLog(entry(date, dayId), ex).sets || 0) + 1);
  function completeAll(date, dayId) {
    const d = dayOf(dayId), e = entry(date, dayId, true);
    d.exercises.forEach((x) => { const l = (e.ex[x.id] = e.ex[x.id] || { sets: 0, load: "", done: false }); l.sets = x.sets; l.done = true; });
    e.ts = Date.now(); markHabit(e); save();
  }
  /** Botão "Começar treino": cria o registro do dia (marca o horário de início). */
  function start(date, dayId) { const e = entry(date, dayId, true); e.started = true; e.t0 = e.t0 || Date.now(); e.ts = Date.now(); save(); return e; }
  const isStarted = (e) => !!(e && (e.started || Object.values(e.ex).some((l) => l.sets > 0)));
  const finishedOn = (date) => Object.values(W().log).some((l) => l.date === date && l.finished);
  function finish(date, dayId) { const e = entry(date, dayId, true); e.finished = true; e.ts = Date.now(); markHabit(e); save(); }
  function reopen(date, dayId) { const e = entry(date, dayId); if (e) { e.finished = false; unmarkHabit(e); save(); } }
  function setLoad(date, dayId, ex, v) { const e = entry(date, dayId, true), l = (e.ex[ex.id] = e.ex[ex.id] || { sets: 0, load: "", done: false }); l.load = String(v).slice(0, 12); save(); }
  /** Última carga registrada (antes deste treino) para o exercício. */
  function lastLoad(ex, date, dayId) {
    const k0 = key(date, dayId);
    const L = Object.entries(W().log).filter(([k, l]) => k !== k0 && l.date <= date && l.ex[ex.id] && l.ex[ex.id].load).sort((a, b) => (a[1].date < b[1].date ? 1 : -1))[0];
    return L ? { load: L[1].ex[ex.id].load, date: L[1].date } : null;
  }
  function history(n = 12) {
    return Object.entries(W().log).map(([k, l]) => { const d = dayOf(l.dayId) || (W().oldDays || {})[l.dayId]; if (!d) return null; const p = progress(d, l); return { k, date: l.date, dayId: l.dayId, dayName: d.name, pct: p.pct, done: p.done, total: p.total, finished: !!l.finished, mins: l.finished && l.t0 ? Math.max(1, Math.round((l.ts - l.t0) / 60000)) : null }; })
      .filter((x) => x && x.done > 0).sort((a, b) => (a.date === b.date ? b.k.localeCompare(a.k) : a.date < b.date ? 1 : -1)).slice(0, n);
  }
  function updateEx(dayId, exId, patch) {
    const d = dayOf(dayId), x = d && d.exercises.find((e) => e.id === exId);
    if (!x) return;
    if (patch.sets) x.sets = Math.min(20, Math.max(1, parseInt(patch.sets, 10) || x.sets));
    if (patch.reps) x.reps = String(patch.reps).replace(/\s+/g, "").slice(0, 12);
    if ("rest" in patch) x.rest = patch.rest ? Math.min(600, parseInt(patch.rest, 10) || 0) || null : null;
    if (patch.name) x.name = String(patch.name).trim().slice(0, 80) || x.name;
    if ("note" in patch) x.note = String(patch.note || "").slice(0, 120);
    if (patch.exKey !== undefined) { x.exKey = patch.exKey; delete x.noImg; }
    if (patch.noImg) x.noImg = true;
    save();
  }
  /* ----- editar o plano inteiro (dias e exercícios) ----- */
  /** Aplica o rascunho do editor. Mantém marcações do treino em andamento dos exercícios que não mudaram de id, descarta as dos removidos e preserva o histórico (dias removidos viram "fantasmas" só para o histórico). */
  function applyPlan(draft) {
    const old = W().plan, plan = normPlan(draft);
    if (!plan.days.length) throw new Error("O plano precisa ter ao menos um dia com exercícios");
    const exOf = new Map(plan.days.flatMap((d) => d.exercises.map((x) => [x.id, x]))), keepDay = new Set(plan.days.map((d) => d.id));
    W().oldDays = W().oldDays || {};
    (old ? old.days : []).forEach((d) => { if (!keepDay.has(d.id)) W().oldDays[d.id] = d; });
    Object.values(W().log).forEach((l) => {
      if (l.finished) return;
      Object.keys(l.ex).forEach((id) => {
        const x = exOf.get(id);
        if (!x) { delete l.ex[id]; return; }
        l.ex[id].sets = Math.min(l.ex[id].sets || 0, x.sets);
        l.ex[id].done = l.ex[id].sets >= x.sets;
      });
    });
    W().plan = { ...plan, created: old ? old.created : Date.now() };
    Object.values(W().log).forEach((l) => { if (!l.finished) syncHabit(l); });
    save();
    return W().plan;
  }
  const PRETTY = { elevacao: "elevação", pelvica: "pélvica", extensao: "extensão", flexao: "flexão", triceps: "tríceps", biceps: "bíceps", gluteo: "glúteo", bulgaro: "búlgaro", avanco: "avanço", hiperextensao: "hiperextensão", maquina: "máquina", frances: "francês", braco: "braço", pe: "pé", anotacao: "anotação", "lombar": "lombar", cruzamento: "cruzamento", abdutora: "abdutora", cadeira: "cadeira", desenvolvimento: "desenvolvimento", agachamento: "agachamento", polia: "polia" };
  const prettyPt = (s) => { const t = s.split(" ").map((w) => PRETTY[w] || w).join(" "); return t[0].toUpperCase() + t.slice(1); };
  let ptMap = null;
  /** Nome em português (do dicionário) para um exercício do banco, ou null. */
  function ptName(index, ex) {
    if (!ptMap) { ptMap = {}; dict.forEach((d) => { const m = matchOne(index, d.pt[0]); if (m && !ptMap[m.id]) ptMap[m.id] = prettyPt(d.pt[0]); }); }
    return ptMap[ex.id] || null;
  }
  /** ~6 alternativas do mesmo músculo principal (equipamento parecido primeiro; nomes em português conhecidos ganham prioridade). */
  function suggest(index, x, n = 6) {
    const base = (x.exKey && index.find((e) => e.id === x.exKey)) || matchOne(index, x.name);
    if (!base) return [];
    ptName(index, base);
    const muscle = base.primaryMuscles[0], bw = new Set(wordsOf(base.name));
    return index.filter((e) => e.id !== base.id && e.primaryMuscles[0] === muscle && e.images.length > 1)
      .map((e) => { const shared = wordsOf(e.name).filter((w) => bw.has(w)).length; return { e, s: (e.equipment === base.equipment ? 3 : 0) + (ptMap[e.id] ? 4 : 0) + (e.category === base.category ? 1 : 0) - (shared >= 3 ? 3 : 0) }; })
      .sort((a, b) => b.s - a.s).slice(0, n).map(({ e }) => ({ e, pt: ptMap[e.id] || null }));
  }
  return { applyPlan, suggest, ptName, habit, gymHabit: habit, migrate, start, isStarted, finishedOn, markHabit, unmarkHabit, W, parseLocal, importText, setPlan, loadIndex, byKey, imgUrl, matchOne, search, autoMatch, queryFor, MUSCLE_PT, defaultDay, entry, exLog, progress, tapSet, addSet, completeAll, finish, reopen, setLoad, lastLoad, history, dayOf, updateEx, planOk, key };
})();

const { userFromToken, bearer } = require("../lib/auth");
const ai = require("../lib/ai");
const guard = require("../lib/guard");
/* Treino com IA (fila de provedores gratuitos de lib/ai.js): action "parse" transforma o texto do cronograma de academia
   em dias e exercícios. Sem chave configurada responde 501 e o app usa o leitor local. */
const J = (raw) => JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido" });
  if (!ai.configured("text")) return res.status(501).json({ error: "IA não configurada" });
  if (!await userFromToken(bearer(req))) return res.status(401).json({ error: "Não autenticado" });
  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ error: "JSON inválido" });
  }
  if (guard.only(body, ["action", "text"]).length) return res.status(400).json({ error: "Campos não permitidos" });
  if (!body || body.action !== "parse") return res.status(400).json({ error: "Ação inválida" });
  const text = guard.scrub(String(body.text || "").trim().slice(0, 30000));
  if (text.length < 15) return res.status(400).json({ error: "Texto muito curto" });
  const prompt = `Extraia o cronograma de treino de academia do texto abaixo. Responda SOMENTE com JSON válido, sem markdown, neste formato:
{"name":"nome curto do plano","days":[{"name":"Treino A — Peito e tríceps","weekday":null,"exercises":[{"name":"Supino reto","sets":4,"reps":"8-10","rest":60,"note":""}]}]}
Regras:
- "days": um item por treino/dia (Treino A/B/C, Segunda, Dia 1…). "weekday" = 0 (domingo) a 6 (sábado) só se o texto ligar o treino a um dia da semana; senão null.
- "sets" = número de séries (inteiro). "reps" = repetições como texto ("10", "8-12", "1min", "falha"). "rest" = descanso em segundos ou null. "note" = observação curta (drop set, bi-set…) ou "".
- Preserve os nomes dos exercícios como estão escritos (em português). Não invente exercícios, séries nem cargas.

TEXTO:
${text}`;
  try {
    const valid = (raw) => { const p = J(raw); if (!Array.isArray(p.days) || !p.days.length || !p.days.some((d) => Array.isArray(d.exercises) && d.exercises.length)) throw new Error("sem treinos"); };
    const r = await ai.run("text", { prompt, max: 6000, validate: valid });
    return res.status(200).json({ plan: J(r.text), provider: r.name });
  } catch {
    return res.status(502).json({ error: "Falha ou resposta inválida da IA" });
  }
};

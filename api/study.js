const { userFromToken, bearer } = require("../lib/auth");
const ai = require("../lib/ai");
const guard = require("../lib/guard");
/* Estudos com IA (fila de provedores gratuitos de lib/ai.js):
   - action "parse": texto de edital/ementa -> matérias e tópicos
   Sem chave configurada responde 501 e o app usa a leitura local. */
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
  const text = guard.scrub(String(body.text || "").trim().slice(0, 40000));
  if (text.length < 20) return res.status(400).json({ error: "Texto muito curto" });
  const prompt = `Extraia a estrutura de estudo do edital, ementa ou conteúdo programático abaixo. Responda SOMENTE com JSON válido, sem markdown, neste formato:
{"subjects":[{"name":"Nome da matéria/disciplina","topics":["tópico 1","tópico 2"]}]}
Regras:
- Uma entrada por matéria/disciplina/módulo, na ordem do texto. Cada item do conteúdo programático vira um tópico curto e autônomo (separe itens numerados ou separados por ponto e vírgula).
- Preserve a redação dos tópicos; não invente conteúdo que não esteja no texto; ignore regras de inscrição, datas, vagas e salários.
- Se não houver matérias nomeadas, use uma única matéria chamada "Conteúdo".

TEXTO:
${text}`;
  try {
    const valid = (raw) => { const p = J(raw); if (!Array.isArray(p.subjects) || !p.subjects.length) throw new Error("sem matérias"); };
    const r = await ai.run("text", { prompt, max: 8000, validate: valid });
    const p = J(r.text);
    const subjects = p.subjects.slice(0, 60).map((s) => ({ name: String(s.name || "Matéria").slice(0, 90), topics: (Array.isArray(s.topics) ? s.topics : []).slice(0, 400).map((t) => String(t).slice(0, 220)).filter(Boolean) })).filter((s) => s.topics.length);
    if (!subjects.length) return res.status(502).json({ error: "Resposta inválida da IA" });
    return res.status(200).json({ subjects, provider: r.name });
  } catch {
    return res.status(502).json({ error: "Falha ou resposta inválida da IA" });
  }
};

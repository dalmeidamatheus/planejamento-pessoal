"use strict";
/* Hábitos agora vivem no hub "Rotina" (core/routine-ui.js): hábito simples, meta com quantidade, treino e estudos.
   Este arquivo só liga o hub à aba e mantém os nomes antigos que outras telas usam (busca, atalhos, página inicial). */
ui.habits = { days: 30 };
VIEWS.habits = () => RoutineUI.view();
AFTER.habits = () => RoutineUI.hydrate();
const streak = (h) => Routine.streak(h);
const HCOL = Routine.COLORS;
ACT.newHabit = () => ACT.rtNew();
function openHabit(id) { id ? ACT.rtEdit({ dataset: { id } }) : ACT.rtNew(); }
/* clicar em "Rotina" no menu lateral estando dentro de uma rotina volta para a lista */
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest('.nav a[data-v="habits"]');
  if (a && view === "habits" && ui.routine && ui.routine.open) { ui.routine.open = null; render(); }
});

"use strict";
/* Treino (desktop): vira uma aba dentro de Hábitos — "Hábitos | Treino". A tela em si está em core/workout-ui.js. */
(() => {
  const habitos = VIEWS.habits, prev = AFTER.habits;
  VIEWS.habits = () => `<div class="toolbar">${WU.tabs()}</div>` + (WU.U().tab === "train" ? WU.view() : habitos());
  AFTER.habits = (sc) => { prev && prev(sc); WU.hydrate(); };
})();

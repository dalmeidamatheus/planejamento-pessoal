"use strict";
/* Treino (celular): aba "Treino" dentro de Hábitos. A tela está em core/workout-ui.js (compartilhada com o desktop). */
(() => {
  const habitos = MV.habits, prev = MA.habits;
  MV.habits = () => `<div class="wk-tabbar">${WU.tabs()}</div>` + (WU.U().tab === "train" ? WU.view() : habitos());
  MA.habits = () => { prev && prev(); WU.hydrate(); };
})();

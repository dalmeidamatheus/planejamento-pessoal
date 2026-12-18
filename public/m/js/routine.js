"use strict";
/* Rotina (celular): o hub é o mesmo do desktop (core/routine-ui.js). */
MV.habits = () => RoutineUI.view();
MA.habits = () => RoutineUI.hydrate();
const goMoreBase = ACT.goMore;
ACT.goMore = () => { if (view === "habits" && ui.routine.open) { ui.routine.open = null; render(); } else goMoreBase(); };

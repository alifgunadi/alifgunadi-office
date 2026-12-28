'use strict';
// Balance simulator for duels (not a test, not loaded by the page): node test/battle-sim.js [duelsPerMatchup] [--json]
// Plays Obsidrake against the eleven agent pets with the real engine and AI at equal levels, with a sensible player policy:
// a Snack at 30% HP or less, otherwise the affordable attack with the highest expected damage.

const { loadBattle } = require('./battle-vm');

const { raw } = loadBattle(['battle-data.js', 'battle-type.js', 'battle-damage.js', 'battle-engine.js', 'battle-ai.js']);
const N = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 3000;

const sim = raw(`(function (N, LEVELS) {
  function playerChoose(d) {
    const me = d.sides[0], foe = d.sides[1];
    if (me.hp * 100 <= 30 * me.stats.maxHp && !battleActionBlocked(d, 0, { type: 'snack' })) return { type: 'snack' };
    let best = null, bestEv = -1;
    for (const sk of battleKnownSkills(me)) {
      if (battleActionBlocked(d, 0, { type: 'skill', skillId: sk.id }) || sk.kind !== 'attack') continue;
      const p = sk.effect && sk.effect.type === 'rally' ? battleRallyPower(me.hp, me.stats.maxHp) : sk.power;
      const ev = battleAiScore(sk, me, foe, p);
      if (ev > bestEv) { best = sk; bestEv = ev; }
    }
    return { type: 'skill', skillId: best.id };
  }
  const out = [];
  const opps = BATTLE_PETS.filter((p) => p.id !== 'obsidrake');
  for (const level of LEVELS) for (const opp of opps) {
    let wins = 0, losses = 0, draws = 0, turns = [], decisions = 0;
    for (let i = 0; i < N; i++) {
      const d = battleDuelNew({ playerPet: battlePetById('obsidrake'), playerLevel: level, oppPet: opp, oppLevel: level, seed: 1000 + i * 7919 + level });
      while (!d.over) battleResolveTurn(d, [playerChoose(d), battleAiChoose(d, 1)]);
      if (d.result === 'win') wins++; else if (d.result === 'loss') losses++; else draws++;
      if (d.reason === 'decision') decisions++;
      turns.push(d.reason === 'decision' ? d.turn : d.turn);
    }
    turns.sort((a, b) => a - b);
    const me = battlePetById('obsidrake');
    let best = -1;
    for (const m of me.moves) { const sk = battleSkillById(m.skillId); if (m.unlockLevel <= 1 && sk.kind === 'attack') best = Math.max(best, battleTypeScoreVs(sk.element, opp.elements)); }
    out.push({ level, opp: opp.id, l1Best: best, win: wins / N, loss: losses / N, draw: draws / N, decision: decisions / N,
      avgTurns: turns.reduce((a, b) => a + b, 0) / N, medianTurns: turns[N >> 1], p90: turns[Math.floor(N * 0.9)] });
  }
  return JSON.stringify(out);
})(${N}, [1, 4, 10])`);

const rows = JSON.parse(sim);
if (process.argv.includes('--json')) { console.log(JSON.stringify(rows)); process.exit(0); }

const TIER = { vanekite: 'hard', rootrace: 'hard', nimbridge: 'hard', stratamole: 'hard', abacowl: 'balanced', flowtter: 'medium', silksentry: 'medium', forgelynx: 'easy', pixifly: 'easy', pipeel: 'easy', lockadillo: 'easy' };
const TARGET = { hard: [30, 45], balanced: [45, 55], medium: [55, 70], easy: [70, 85] };
const pct = (x) => (x * 100).toFixed(1) + '%';
for (const level of [1, 4, 10]) {
  console.log(`\nLevel ${level} (equal levels, ${N} duels per matchup)`);
  console.log('opponent      tier      L1best  win     loss    draw    decision  avg turns  median  p90');
  for (const r of rows.filter((x) => x.level === level)) {
    console.log(`${r.opp.padEnd(13)} ${TIER[r.opp].padEnd(9)} ${String(r.l1Best).padStart(5)}   ${pct(r.win).padStart(6)}  ${pct(r.loss).padStart(6)}  ${pct(r.draw).padStart(6)}  ${pct(r.decision).padStart(7)}   ${r.avgTurns.toFixed(2).padStart(8)}   ${String(r.medianTurns).padStart(4)}  ${String(r.p90).padStart(4)}`);
  }
  console.log('tier       win rate  target');
  for (const t of Object.keys(TARGET)) {
    const rs = rows.filter((x) => x.level === level && TIER[x.opp] === t);
    const w = rs.reduce((a, r) => a + r.win, 0) / rs.length * 100;
    console.log(`${t.padEnd(10)} ${w.toFixed(1).padStart(7)}%  ${TARGET[t][0]}-${TARGET[t][1]}%`);
  }
  const ns = rows.filter((x) => x.level === level && x.l1Best >= 0);
  console.log(`avg turns (matchups where the best level 1 skill is Normal or Strong): ${(ns.reduce((a, r) => a + r.avgTurns, 0) / ns.length).toFixed(2)}`);
  console.log(`Decision share overall: ${pct(rows.filter((x) => x.level === level).reduce((a, r) => a + r.decision, 0) / 11)}`);
}

// Generates the 365 daily puzzles and the 29 February bonus puzzle into puzzles.json. Run: node gen.js   Then: node build.js && node check.js
const C = require('./core.js'), fs = require('fs');
const START = '2026-12-11', DAYS = 365, SEED = 20261211, BONUS = [9, 2];   // BONUS is [size, grade] of the 29 February puzzle
// Weekday (0 = Sunday) -> [grid size, grade]. Monday is the easiest day and Sunday is the hardest.
const PLAN = { 1: [6, 0], 2: [7, 0], 3: [7, 1], 4: [8, 1], 5: [8, 2], 6: [9, 2], 0: [9, 3] };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(SEED);

// One attempt from the core, plus a full search to confirm the single solution.
function attempt(n, target) {
  const a = C.attempt(n, target, R);
  if (!a) return null;
  const P = C.parse(a.str), sols = C.solveAll(P.n, P.clues, 2);
  if (sols.length !== 1 || sols[0].join() !== a.rows.join()) throw new Error('rule-based solver disagrees with full search');
  return a;
}
function make(n, target, seen) {
  for (let tries = 1; ; tries++) {
    const a = attempt(n, target);
    if (!a) continue;
    const key = C.canon(a.str);
    if (seen.has(key)) continue;                               // no repeats, rotations or mirror images
    seen.add(key);
    return a;
  }
}
if (require.main === module) {
  const seen = new Set(), puzzles = new Array(DAYS), t0 = Date.now();
  const [y, m, d] = START.split('-').map(Number);
  for (let i = 0; i < DAYS; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i)), [n, target] = PLAN[dt.getUTCDay()];
    const a = make(n, target, seen);
    puzzles[C.dayNum(dt.toISOString().slice(0, 10)) - 1] = [a.str, a.grade, a.steps];   // stored by day of the year, so 1 January is first
  }
  const b = make(BONUS[0], BONUS[1], seen), bonus = [b.str, b.grade, b.steps];           // made last, so the other 365 do not change
  // The checksum lets check.js notice any change to the data, even one that leaves a valid puzzle.
  const sum = require('crypto').createHash('sha256').update(puzzles.concat([bonus]).map(p => p.join('|')).join('\n')).digest('hex');
  fs.writeFileSync(__dirname + '/puzzles.json', JSON.stringify({ start: START, sum, puzzles, bonus }));
  console.log(`wrote ${puzzles.length + 1} puzzles in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
module.exports = { PLAN, START, DAYS, BONUS, attempt };

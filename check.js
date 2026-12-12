// Re-verifies every shipped puzzle from the data inside index.html. Run: node check.js [path-to-html]
// It runs the solver code that is inside the page, so the page's own hint solver is what gets tested.
const fs = require('fs'), vm = require('vm');
const file = process.argv[2] || __dirname + '/index.html';
const html = fs.readFileSync(file, 'utf8');
const between = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b); if (i < 0 || j < i) { console.log('FAIL: marker missing ' + a); process.exit(1); } return html.slice(i + a.length, j); };
const box = { self: {} }; vm.runInNewContext(between('/*CORE-BEGIN*/', '/*CORE-END*/'), box);
const C = box.self.Core, data = JSON.parse(between('<script id="data" type="application/json">', '</script><!--DATA-END-->'));
const PLAN = { 1: [6, 0], 2: [7, 0], 3: [7, 1], 4: [8, 1], 5: [8, 2], 6: [9, 2], 0: [9, 3] }; // weekday -> [size, grade]
const DAYS = 365, START = '2026-12-11', BONUS = [9, 2], errors = [], seen = new Map(), dist = {}, ruleUse = {};
const fail = (i, date, msg) => errors.push(`${i < 0 ? 'Bonus' : '#' + (i + 1)} ${date}: ${msg}`);
if (data.start !== START) errors.push('start date is ' + data.start + ', expected ' + START);
const sum = require('crypto').createHash('sha256').update(data.puzzles.concat([data.bonus || []]).map(p => p.join('|')).join('\n')).digest('hex');
if (sum !== data.sum) errors.push('checksum mismatch. The puzzle data changed after it was generated.');
if (data.puzzles.length !== DAYS) errors.push('expected ' + DAYS + ' puzzles, found ' + data.puzzles.length);
const [y, m, d] = START.split('-').map(Number);
let stepSum = 0;
const DN = { '2026-01-01': 1, '2027-02-28': 59, '2027-03-01': 60, '2028-02-29': 0, '2028-03-01': 60, '2028-12-31': 365 };   // a date's puzzle number
for (const s in DN) if (C.dayNum(s) !== DN[s]) errors.push(`dayNum(${s}) is ${C.dayNum(s)}, expected ${DN[s]}`);
const one = (e, i, date, size, wantGrade) => {
  if (!e) return fail(i, date, 'no puzzle for this date');
  const [str, g, steps] = e;
  let P; try { P = C.parse(str); } catch (err) { return fail(i, date, err.message); }
  if (P.n !== size) fail(i, date, `size ${P.n}, the weekday needs ${size}`);
  if (g !== wantGrade) fail(i, date, `shipped grade ${C.GRADES[g]}, the weekday needs ${C.GRADES[wantGrade]}`);
  const sols = C.solveAll(P.n, P.clues, 2);                       // 1. exactly one solution, by full search
  if (sols.length !== 1) return fail(i, date, sols.length ? 'more than one solution' : 'no solution');
  if (!C.checkAnswer(P.n, P.clues, sols[0])) fail(i, date, 'answer checker rejects the solution');
  const gr = C.grade(P.n, P.clues);                               // 2. solvable by the named rules, no search
  if (!gr) return fail(i, date, 'the rule-based solver cannot solve it');
  if (gr.rows.join() !== sols[0].join()) fail(i, date, 'rule-based answer differs from full search');
  if (gr.grade !== g) fail(i, date, `grade is ${C.GRADES[gr.grade]}, shipped ${C.GRADES[g]}`);  // 3. grade matches
  if (gr.steps !== steps) fail(i, date, `step count is ${gr.steps}, shipped ${steps}`);
  const key = C.canon(str);                                       // 4. no repeat, rotation or mirror image
  if (seen.has(key)) fail(i, date, 'same grid as #' + (seen.get(key) + 1) + ' (maybe turned or mirrored)'); else seen.set(key, i);
  const label = `${C.GRADES[gr.grade]} ${P.n}x${P.n}`; dist[label] = (dist[label] || 0) + 1; stepSum += gr.steps;
  for (const k in gr.counts) ruleUse[C.RULES[k].name] = (ruleUse[C.RULES[k].name] || 0) + 1;
};
for (let k = 0; k < DAYS; k++) {   // the first year in date order. Each weekday has its size and grade. The data is stored by day of the year.
  const dt = new Date(Date.UTC(y, m - 1, d + k)), date = dt.toISOString().slice(0, 10), [size, wantGrade] = PLAN[dt.getUTCDay()];
  one(data.puzzles[C.dayNum(date) - 1], C.dayNum(date) - 1, date, size, wantGrade);
}
one(data.bonus, -1, '29 February', BONUS[0], BONUS[1]);
if (fs.existsSync(__dirname + '/core.js') && between('/*CORE-BEGIN*/', '/*CORE-END*/').trim() !== fs.readFileSync(__dirname + '/core.js', 'utf8').trim())
  errors.push('the solver inside the page differs from core.js. Run node build.js.');
console.log(`Checked ${data.puzzles.length + 1} puzzles from ${file.split('/').pop()}, ${START} onward.`);
console.log('Difficulty: ' + Object.keys(dist).map(k => `${k}: ${dist[k]}`).join(', '));
console.log('Puzzles that use each rule: ' + Object.keys(ruleUse).map(k => `${k} ${ruleUse[k]}`).join(', '));
console.log('Average rule steps per puzzle: ' + (stepSum / Math.max(1, data.puzzles.length)).toFixed(1));
if (errors.length) { console.log(`FAIL: ${errors.length} problem(s)`); errors.slice(0, 20).forEach(e => console.log('  ' + e)); process.exit(1); }
console.log('PASS: every puzzle has exactly one solution, is solvable by the named rules, matches its grade, and no grid repeats.');

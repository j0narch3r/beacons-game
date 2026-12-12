/* Beacons core: puzzle parsing, full solver, rule-based solver, grading.
   This file is copied into index.html by build.js. check.js runs the copy inside index.html. */
(function (root) {
  'use strict';
  var GRADES = ['Easy', 'Medium', 'Hard', 'Expert'];
  var RULES = {
    diamond:   { name: 'Too close',      tier: 0 },
    line:      { name: 'Row and column', tier: 0 },
    last:      { name: 'Last cell',      tier: 0 },
    ringLast:  { name: 'Last ring cell', tier: 0 },
    ringLine:  { name: 'Ring in a line', tier: 1 },
    ringCross: { name: 'Ring crossing',  tier: 2 },
    pair:      { name: 'Locked pair',    tier: 3 }
  };
  var ORDER = ['diamond', 'line', 'last', 'ringLast', 'ringLine', 'ringCross', 'pair'];
  function dist(a, b, c, d) { return Math.abs(a - c) + Math.abs(b - d); }

  // A puzzle string has n*n characters, row by row. '.' is a blank cell. A digit is a clue.
  function parse(str) {
    var n = Math.round(Math.sqrt(str.length)), clues = [];
    if (n * n !== str.length) throw new Error('bad puzzle length');
    for (var i = 0; i < str.length; i++) {
      if (str[i] === '.') continue;
      var d = parseInt(str[i], 36);
      if (!(d >= 1)) throw new Error('bad clue');
      clues.push({ r: (i / n) | 0, c: i % n, d: d });
    }
    return { n: n, clues: clues };
  }

  // Full search. Returns up to `limit` solutions. A solution is an array: row -> column of its beacon.
  function solveAll(n, clues, limit) {
    var forb = new Uint8Array(n * n), out = [], p = [], used = [], r, c, k;
    for (k = 0; k < clues.length; k++)
      for (r = 0; r < n; r++) for (c = 0; c < n; c++)
        if (dist(r, c, clues[k].r, clues[k].c) < clues[k].d) forb[r * n + c] = 1;
    function leafOK() {
      for (var k = 0; k < clues.length; k++) {
        var ok = false;
        for (var i = 0; i < n && !ok; i++) ok = dist(clues[k].r, clues[k].c, i, p[i]) === clues[k].d;
        if (!ok) return false;
      }
      return true;
    }
    (function go(r) {
      if (out.length >= limit) return;
      if (r === n) { if (leafOK()) out.push(p.slice()); return; }
      for (var c = 0; c < n; c++) {
        if (used[c] || forb[r * n + c]) continue;
        used[c] = true; p[r] = c; go(r + 1); used[c] = false;
      }
    })(0);
    return out;
  }

  // The answer checker. It tests the rules directly and does not need the stored solution.
  function checkAnswer(n, clues, rows) {
    var seen = [], r, k, i;
    for (r = 0; r < n; r++) { if (!(rows[r] >= 0 && rows[r] < n) || seen[rows[r]]) return false; seen[rows[r]] = true; }
    for (k = 0; k < clues.length; k++) {
      var m = 99;
      for (i = 0; i < n; i++) m = Math.min(m, dist(clues[k].r, clues[k].c, i, rows[i]));
      if (m !== clues[k].d) return false;
    }
    return true;
  }

  // Solver state. open[r*n+c] = 1 while the cell can still hold a beacon. row[r] = column of a placed beacon, or -1.
  function newState(n, clues, beacons, crosses) {
    var S = { n: n, clues: clues, open: new Uint8Array(n * n).fill(1), row: new Array(n).fill(-1) }, i;
    for (i = 0; i < clues.length; i++) S.open[clues[i].r * n + clues[i].c] = 0;
    if (crosses) for (i = 0; i < crosses.length; i++) S.open[crosses[i][0] * n + crosses[i][1]] = 0;
    if (beacons) for (i = 0; i < beacons.length; i++) { S.row[beacons[i][0]] = beacons[i][1]; S.open[beacons[i][0] * n + beacons[i][1]] = 1; }
    return S;
  }
  function ring(S, k) {
    var n = S.n, L = [], sat = false;
    for (var r = 0; r < n; r++) {
      var w = k.d - Math.abs(r - k.r);
      if (w < 0) continue;
      var cs = w ? [k.c - w, k.c + w] : [k.c];
      for (var j = 0; j < cs.length; j++) {
        var c = cs[j];
        if (c < 0 || c >= n || !S.open[r * n + c]) continue;
        L.push([r, c]);
        if (S.row[r] === c) sat = true;
      }
    }
    return { L: L, sat: sat };
  }
  var FIND = {
    diamond: function (S) {
      var n = S.n;
      for (var i = 0; i < S.clues.length; i++) {
        var k = S.clues[i], rm = [];
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++)
          if (S.open[r * n + c] && dist(r, c, k.r, k.c) < k.d) rm.push([r, c]);
        if (rm.length) return { clue: i, remove: rm,
          text: 'Every cell fewer than ' + k.d + ' steps from this ' + k.d + ' cell is empty. A beacon there would be too close.' };
      }
    },
    line: function (S) {
      var n = S.n;
      for (var r = 0; r < n; r++) {
        var c = S.row[r], rm = [];
        if (c < 0) continue;
        for (var i = 0; i < n; i++) {
          if (i !== c && S.open[r * n + i]) rm.push([r, i]);
          if (i !== r && S.open[i * n + c]) rm.push([i, c]);
        }
        if (rm.length) return { from: [r, c], remove: rm,
          text: 'This beacon is the only one in its row and its column. Every other cell in that row and column is empty.' };
      }
    },
    last: function (S) {
      var n = S.n, r, c, k, at;
      var colHas = []; for (r = 0; r < n; r++) if (S.row[r] >= 0) colHas[S.row[r]] = true;
      for (r = 0; r < n; r++) {
        if (S.row[r] >= 0) continue;
        for (k = 0, c = 0; c < n; c++) if (S.open[r * n + c]) { k++; at = c; }
        if (k === 1) return { place: [r, at], rows: [r], text: 'Row ' + (r + 1) + ' has one open cell left. Its beacon goes there.' };
      }
      for (c = 0; c < n; c++) {
        if (colHas[c]) continue;
        for (k = 0, r = 0; r < n; r++) if (S.open[r * n + c]) { k++; at = r; }
        if (k === 1) return { place: [at, c], cols: [c], text: 'Column ' + (c + 1) + ' has one open cell left. Its beacon goes there.' };
      }
    },
    ringLast: function (S) {
      for (var i = 0; i < S.clues.length; i++) {
        var k = S.clues[i], g = ring(S, k);
        if (!g.sat && g.L.length === 1) return { clue: i, place: g.L[0], ring: g.L,
          text: 'This ' + k.d + ' cell needs a beacon exactly ' + k.d + (k.d === 1 ? ' step' : ' steps') + ' away. One such cell is still open, so the beacon goes there.' };
      }
    },
    ringLine: function (S) {
      var n = S.n;
      for (var i = 0; i < S.clues.length; i++) {
        var k = S.clues[i], g = ring(S, k), L = g.L;
        if (g.sat || L.length < 2) continue;
        for (var axis = 0; axis < 2; axis++) {
          var v = L[0][axis];
          if (!L.every(function (l) { return l[axis] === v; })) continue;
          var rm = [];
          for (var j = 0; j < n; j++) {
            var r = axis ? j : v, c = axis ? v : j;
            if (S.open[r * n + c] && !L.some(function (l) { return l[0] === r && l[1] === c; })) rm.push([r, c]);
          }
          var what = (axis ? 'column ' : 'row ') + (v + 1);
          if (rm.length) return { clue: i, ring: L, remove: rm, rows: axis ? [] : [v], cols: axis ? [v] : [],
            text: 'Every open cell ' + k.d + ' steps from this ' + k.d + ' cell is in ' + what + '. The beacon of ' + what + ' must be one of them, so the other cells in ' + what + ' are empty.' };
        }
      }
    },
    ringCross: function (S) {
      var n = S.n;
      for (var i = 0; i < S.clues.length; i++) {
        var k = S.clues[i], g = ring(S, k), L = g.L, rm = [];
        if (g.sat || L.length < 2) continue;
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
          if (!S.open[r * n + c] || S.row[r] === c) continue;
          if (L.some(function (l) { return l[0] === r && l[1] === c; })) continue;
          if (L.every(function (l) { return l[0] === r || l[1] === c; })) rm.push([r, c]);
        }
        if (rm.length) return { clue: i, ring: L, remove: rm,
          text: 'A beacon in a marked cell would share a row or column with every open cell ' + k.d + ' steps from this ' + k.d + ' cell. The ' + k.d + ' cell would then have no beacon at the right distance. The marked cells are empty.' };
      }
    },
    pair: function (S) {
      var n = S.n;
      for (var T = 0; T < 2; T++) {
        var sets = [], i, j, m;
        for (i = 0; i < n; i++) { var s = []; for (j = 0; j < n; j++) if (T ? S.open[j * n + i] : S.open[i * n + j]) s.push(j); sets.push(s); }
        for (i = 0; i < n; i++) for (m = i + 1; m < n; m++) {
          var a = sets[i], b = sets[m];
          if (a.length !== 2 || b.length !== 2 || a[0] !== b[0] || a[1] !== b[1]) continue;
          var rm = [];
          for (var o = 0; o < n; o++) {
            if (o === i || o === m) continue;
            for (j = 0; j < 2; j++) if (T ? S.open[a[j] * n + o] : S.open[o * n + a[j]]) rm.push(T ? [a[j], o] : [o, a[j]]);
          }
          var A = T ? 'Columns ' : 'Rows ', B = T ? 'rows ' : 'columns ';
          if (rm.length) return { remove: rm, rows: T ? a : [i, m], cols: T ? [i, m] : a,
            text: A + (i + 1) + ' and ' + (m + 1) + ' can only use ' + B + (a[0] + 1) + ' and ' + (a[1] + 1) + '. Their two beacons fill those ' + B.trim() + ', so the other cells there are empty.' };
        }
      }
    }
  };
  // The next deduction from state S using rules up to maxTier. Returns null when no rule applies.
  function findStep(S, maxTier) {
    for (var i = 0; i < ORDER.length; i++) {
      var key = ORDER[i];
      if (RULES[key].tier > maxTier) break;
      var st = FIND[key](S);
      if (st) { st.rule = key; st.name = RULES[key].name; st.tier = RULES[key].tier; return st; }
    }
    return null;
  }
  function applyStep(S, st) {
    if (st.place) S.row[st.place[0]] = st.place[1];
    if (st.remove) for (var i = 0; i < st.remove.length; i++) S.open[st.remove[i][0] * S.n + st.remove[i][1]] = 0;
  }
  function isDone(S) { for (var r = 0; r < S.n; r++) if (S.row[r] < 0) return false; return true; }
  // Rule-based solve with no search.
  function logicSolve(n, clues, maxTier) {
    var S = newState(n, clues), steps = [], counts = {};
    while (!isDone(S)) {
      var st = findStep(S, maxTier);
      if (!st) return { solved: false, steps: steps, counts: counts, rows: S.row };
      applyStep(S, st); steps.push(st); counts[st.rule] = (counts[st.rule] || 0) + 1;
    }
    return { solved: true, steps: steps, counts: counts, rows: S.row };
  }
  // Grade = the lowest rule tier that solves the puzzle. Returns null if the rules cannot solve it.
  function grade(n, clues) {
    for (var t = 0; t < GRADES.length; t++) {
      var res = logicSolve(n, clues, t);
      if (res.solved) return { grade: t, steps: res.steps.length, counts: res.counts, rows: res.rows };
    }
    return null;
  }
  // Smallest of the 8 rotated and mirrored copies of the puzzle string.
  function canon(str) {
    var n = Math.round(Math.sqrt(str.length)), best = null;
    for (var t = 0; t < 8; t++) {
      var s = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        var a = r, b = c, x;
        if (t & 4) { x = a; a = b; b = x; }
        if (t & 1) a = n - 1 - a;
        if (t & 2) b = n - 1 - b;
        s += str[a * n + b];
      }
      if (best === null || s < best) best = s;
    }
    return best;
  }
  // One try at a random puzzle of size n whose grade is exactly `target`. rnd() returns numbers from 0 up to 1.
  // It picks a random beacon layout, shows every number, then removes numbers one at a time
  // while the rule-based solver (limited to the target grade's rules) can still solve the puzzle.
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function attempt(n, target, rnd) {
    var p = [], all = [], r, c, i;
    for (i = 0; i < n; i++) p.push(i);
    shuffle(p, rnd);
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
      if (p[r] === c) continue;
      var m = 99;
      for (i = 0; i < n; i++) m = Math.min(m, dist(r, c, i, p[i]));
      all.push({ r: r, c: c, d: m });
    }
    shuffle(all, rnd);
    var cl = all.slice();
    all.forEach(function (k) { var t = cl.filter(function (x) { return x !== k; }); if (logicSolve(n, t, target).solved) cl = t; });
    cl.sort(function (a, b) { return a.r - b.r || a.c - b.c; });
    var g = grade(n, cl);
    if (!g || g.grade !== target) return null;                 // the grade must be exactly the target
    var s = [];
    for (i = 0; i < n * n; i++) s.push('.');
    cl.forEach(function (k) { s[k.r * n + k.c] = String(k.d); });
    return { str: s.join(''), grade: g.grade, steps: g.steps, rows: p };
  }
  // Puzzle number for a date 'YYYY-MM-DD': the day of a 365-day year, so 1 March is 60 in every year. 29 February gives 0, the bonus puzzle.
  var CUM = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  function dayNum(s) { var m = +s.slice(5, 7), d = +s.slice(8, 10); return m === 2 && d === 29 ? 0 : CUM[m - 1] + d; }
  var Core = { GRADES: GRADES, dayNum: dayNum, attempt: attempt, RULES: RULES, parse: parse, solveAll: solveAll, checkAnswer: checkAnswer, newState: newState,
    findStep: findStep, applyStep: applyStep, isDone: isDone, logicSolve: logicSolve, grade: grade, canon: canon };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof self !== 'undefined' ? self : this);

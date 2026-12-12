// Drives the real page in headless Chrome with touch, mouse and keyboard input. Needs Chrome and Node 22 or newer.
// Run: node browser-test.js      (set CHROME=/path/to/chrome if it is somewhere else)
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL0 = 'file://' + path.join(__dirname, 'index.html'), SHOTS = process.env.SHOTS || '';
const port = 9300 + Math.floor(Math.random() * 600), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'beacon-test-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, seq = 0, fails = 0, passes = 0;
const waiting = new Map(), requests = [], problems = [], loadWaiters = [];
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, { res, rej, method }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' in ' + expr); return r.result.value; };
const ok = (cond, what) => { if (cond) passes++; else { fails++; console.log('  FAIL: ' + what); } };
const center = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const cell = i => `#grid .cell[data-i="${i}"]`;
const cls = i => ev(`document.querySelector('${cell(i)}').className`);
async function touchTap(sel) { const [x, y] = await center(sel); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
async function click(sel, button = 'left') { const [x, y] = await center(sel); const p = { x, y, button, clickCount: 1, buttons: button === 'left' ? 1 : 2 }; await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p }); }
async function key(k, code) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code || k, text: k.length === 1 ? k : undefined }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code || k }); }
async function go(url) { const p = new Promise((r, j) => { loadWaiters.push(r); setTimeout(() => j(new Error('page load timed out: ' + url)), 15000); }); await send('Page.navigate', { url }); await p; await sleep(150); }
async function shot(name) { if (!SHOTS) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
// Page-side helpers: the puzzle and its answer for the day on screen, read from the shipped data.
const PAGE = `window.T={puz(s){const d=JSON.parse(document.getElementById('data').textContent);const P=Core.parse(d.puzzles[Core.dayNum(s)-1][0]);P.sol=Core.logicSolve(P.n,P.clues,3).rows;P.clueIdx=P.clues.map(k=>k.r*P.n+k.c);return P},
 cells(){return [...document.querySelectorAll('#grid .cell')].map(e=>e.className)},rec(d){return JSON.parse(localStorage.getItem('beacon-steps:v1')).games[d]}};true`;

(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { await sleep(100); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch (e) {} }
  if (!target) throw new Error('Chrome did not start');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(w.method + ': ' + d.error.message)) : w.res(d.result); return; }
    if (d.method === 'Network.requestWillBeSent') requests.push(d.params.request.url);
    if (d.method === 'Runtime.exceptionThrown') problems.push('exception: ' + (d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push('log: ' + d.params.entry.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') problems.push('console.error');
    if (d.method === 'Page.loadEventFired') loadWaiters.splice(0).forEach(r => r()); };
  for (const dom of ['Page', 'Runtime', 'Network', 'Log']) await send(dom + '.enable');
  // Pretend it is Monday 21 Dec 2026, ten days after the first puzzle, so the archive has eleven days.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const R=Date,base=new R(2026,11,21,10,0,0).getTime(),t0=R.now();class D extends R{constructor(...a){if(a.length)super(...a);else super(base+(R.now()-t0));}static now(){return base+(R.now()-t0);}}window.Date=D;})();` });

  console.log('Phone, 390 x 844, touch input');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await go(URL0); await ev(PAGE);
  ok(await ev(`document.getElementById('dHelp').open`), 'help opens on the first visit');
  for (let i = 0; i < 8; i++) await touchTap('#exNext');
  ok(/Solved/.test(await ev(`document.getElementById('extext').textContent`)), 'worked example reaches the solved state');
  ok((await ev(`[...document.querySelectorAll('#exgrid .cell.b')].length`)) === 4, 'worked example shows 4 beacons');
  await shot('phone-help.png');
  await touchTap('#dHelp form button');
  ok(!(await ev(`document.getElementById('dHelp').open`)), 'help closes');
  const label = await ev(`document.getElementById('plabel').textContent`);
  ok(/#355/.test(label) && /Mon, 21 Dec 2026/.test(label) && /Easy 6×6/.test(label), 'today label is right: ' + label);
  const P = await ev(`T.puz('2026-12-21')`), n = P.n, free = [...Array(n * n).keys()].filter(i => !P.clueIdx.includes(i));
  const a = free[0];
  await touchTap(cell(a)); ok(/ x/.test(await cls(a)), 'first tap sets a cross');
  await touchTap(cell(a)); ok(/ b/.test(await cls(a)), 'second tap sets a beacon');
  await touchTap(cell(a)); ok(!/ [xb]( |$)/.test(await cls(a)), 'third tap clears the cell');
  let run = -1; for (let i = 0; i + 2 < n * n && run < 0; i++) if (i % n <= n - 3 && [i, i + 1, i + 2].every(j => free.includes(j))) run = i;
  const [x1, y1] = await center(cell(run)), [x2, y2] = await center(cell(run + 1)), [x3, y3] = await center(cell(run + 2));
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x3, y: y3 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok((await ev(`T.cells()`)).filter(c => / x/.test(c)).length === 3, 'drag draws three crosses');
  await touchTap('#bUndo'); ok((await ev(`T.cells()`)).filter(c => / x/.test(c)).length === 0, 'undo removes the drag as one step');
  await touchTap('#bRedo'); ok((await ev(`T.cells()`)).filter(c => / x/.test(c)).length === 3, 'redo brings it back');
  await touchTap('#bReset'); ok((await ev(`T.cells()`)).filter(c => / [xb]( |$)/.test(c)).length === 0, 'clear empties the grid');
  const clue0 = P.clueIdx[0];
  await touchTap(cell(clue0)); ok((await ev(`T.cells()`)).some(c => /hl-ring/.test(c)) && / pin/.test(await cls(clue0)), 'tap on a number shows its ring');
  await touchTap(cell(clue0)); ok(!(await ev(`T.cells()`)).some(c => /hl-ring/.test(c)), 'second tap hides the ring');
  await touchTap('#bHint');
  ok(!(await ev(`document.getElementById('hint').hidden`)) && /^Hint: /.test(await ev(`document.getElementById('hname').textContent`)), 'hint panel shows a rule name');
  await shot('phone-hint.png');
  const before = (await ev(`T.cells()`)).join();
  await touchTap('#hApply');
  ok((await ev(`document.getElementById('hint').hidden`)) && (await ev(`T.cells()`)).join() !== before, 'apply changes the grid and closes the hint');
  await touchTap('#bCheck'); ok(/No mistakes/.test(await ev(`document.getElementById('msg').textContent`)), 'check reports no mistakes after a hint');
  await touchTap('#mB');
  const cur = await ev(`T.cells()`), wrongCell = free.find(i => P.sol[(i / n) | 0] !== i % n && !/ [xb]( |$)/.test(cur[i]));
  await touchTap(cell(wrongCell)); ok(/ b/.test(await cls(wrongCell)), 'beacon mode places a beacon with one tap');
  await touchTap('#bCheck'); ok(/ wrong/.test(await cls(wrongCell)) && /1 mark is wrong/.test(await ev(`document.getElementById('msg').textContent`)), 'check outlines the wrong beacon');
  await touchTap('#bHint'); ok(/Press Check/.test(await ev(`document.getElementById('msg').textContent`)), 'hint refuses while a mark is wrong');
  await touchTap(cell(wrongCell));
  for (let r = 0; r < n; r++) { const i = r * n + P.sol[r]; if (!/ b( |$)/.test(await cls(i))) await touchTap(cell(i)); }
  ok((await ev(`document.getElementById('grid').classList.contains('won')`)) && !(await ev(`document.getElementById('dDone').open`)), 'the last beacon marks the grid as solved and starts the solve sequence');
  for (let i = 0; i < 40 && !(await ev(`document.getElementById('dDone').open`)); i++) await sleep(100);
  ok(await ev(`document.getElementById('dDone').open`), 'solved dialog opens after the solve sequence');
  ok(/You solved puzzle #355/.test(await ev(`document.getElementById('dtext').textContent`)), 'solved text names the puzzle');
  const share = await ev(`document.getElementById('sharebox').value`);
  ok(/^Beacons #355 · Mon, 21 Dec 2026\nEasy 6×6 · solved in \d+:\d\d\nHints 1 · Checks 2\nhttps:\/\/j0narch3r\.github\.io\/beacons-game\/$/.test(share), 'share text is spoiler-free and ends with the public address: ' + JSON.stringify(share));
  ok(/1day streak/.test(await ev(`document.getElementById('dstats').textContent`)), 'streak is 1 day');
  const rec = await ev(`T.rec('2026-12-21')`); ok(rec && rec.done && rec.on === '2026-12-21' && rec.h === 1 && rec.k === 2, 'result is saved in localStorage');
  await shot('phone-done.png');
  await touchTap('#dShare'); await sleep(100);
  ok(/Copied/.test(await ev(`document.getElementById('dShare').textContent`)), 'copy button reports Copied');
  let clip = null; try { await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }); clip = await ev(`navigator.clipboard.readText()`); } catch (e) { clip = 'unreadable: ' + e.message; }
  ok(clip === share, 'the clipboard holds the share text: ' + JSON.stringify(clip));
  await touchTap('#dArch');
  ok(await ev(`document.getElementById('dArchive').open`) && (await ev(`document.querySelectorAll('#alist button').length`)) === 11, 'archive lists 11 days');
  ok(/Solved/.test(await ev(`document.querySelector('#alist button').textContent`)), 'archive marks today as solved');
  await shot('phone-archive.png');
  await touchTap('#alist button[data-date="2026-12-13"]');
  const l2 = await ev(`document.getElementById('plabel').textContent`);
  ok(/#347/.test(l2) && /Sun, 13 Dec 2026/.test(l2) && /Expert 9×9/.test(l2), 'archive opens the chosen day: ' + l2);
  ok(!(await ev(`document.getElementById('bToday').hidden`)), 'back-to-today button shows on an archive day');
  const box = await ev(`(()=>{const g=document.getElementById('grid').getBoundingClientRect(),c=document.querySelector('#grid .cell').getBoundingClientRect();return {l:g.left,r:g.right,cell:c.width,sw:document.documentElement.scrollWidth}})()`);
  ok(box.l >= 0 && box.r <= 390 && box.sw <= 390, 'the 9×9 grid fits a 390 px screen with no sideways scroll');
  ok(box.cell >= 38, 'a 9×9 cell is at least 38 px wide on the phone: ' + box.cell.toFixed(1));
  await touchTap('#bHint'); await shot('phone-9x9-hint.png'); await touchTap('#hClose');
  await touchTap('#bArchive'); await ev(`document.getElementById('pGrade').value='3';document.getElementById('pSize').value='8'`); await touchTap('#pNew');
  const l3 = await ev(`document.getElementById('plabel').textContent`); ok(/^Practice · Expert 8×8/.test(l3), 'practice mode makes a puzzle of the chosen level and size: ' + l3);
  await go(URL0); await ev(PAGE);
  ok(!(await ev(`document.getElementById('dHelp').open`)), 'help does not open on the second visit');
  ok(/You solved this puzzle/.test(await ev(`document.getElementById('msg').textContent`)) && (await ev(`document.getElementById('grid').classList.contains('won')`)), 'a reload keeps the solved state');
  ok((await ev(`T.cells()`)).filter(c => / b( |$)/.test(c)).length === n, 'a reload restores the beacons');

  console.log('Desktop, 1200 x 900, mouse and keyboard');
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  await go(URL0 + '?d#2026-12-12'); await ev(PAGE);
  const l4 = await ev(`document.getElementById('plabel').textContent`); ok(/#346/.test(l4) && /Hard 9×9/.test(l4), 'a date in the address opens that day: ' + l4);
  const Q = await ev(`T.puz('2026-12-12')`), free2 = [...Array(81).keys()].filter(i => !Q.clueIdx.includes(i));
  await click(cell(free2[0])); ok(/ x/.test(await cls(free2[0])), 'left click sets a cross');
  await click(cell(free2[1]), 'right'); ok(/ b/.test(await cls(free2[1])), 'right click sets a beacon');
  ok(/ dim/.test(await cls(free2.find(i => i % 9 === free2[1] % 9 && i !== free2[1] && i !== free2[0]))), 'cells in the beacon column show the dot');
  await ev(`document.querySelector('${cell(free2[5])}').focus()`);
  await key('ArrowDown'); const f = +(await ev(`document.activeElement.dataset.i`)); ok(f === free2[5] + 9, 'arrow key moves the focus');
  if (!Q.clueIdx.includes(f)) { await key('b', 'KeyB'); ok(/ b/.test(await cls(f)), 'B key sets a beacon'); await key('x', 'KeyX'); ok(/ x/.test(await cls(f)), 'X key sets a cross'); await key('z', 'KeyZ'); ok(/ b/.test(await cls(f)), 'Z key undoes'); await key('y', 'KeyY'); ok(/ x/.test(await cls(f)), 'Y key redoes'); await key('Delete'); ok(!/ [xb]( |$)/.test(await cls(f)), 'Delete clears'); }
  await key('h', 'KeyH'); ok(!(await ev(`document.getElementById('hint').hidden`)) || /Press Check/.test(await ev(`document.getElementById('msg').textContent`)), 'H key asks for a hint');
  const th = await ev(`document.documentElement.dataset.theme`);
  await click('#bTheme'); const th2 = await ev(`document.documentElement.dataset.theme`); ok(th2 !== th && /^(dark|light)$/.test(th2), 'theme button switches the theme');
  await ev(`document.documentElement.dataset.theme==='dark'||document.getElementById('bTheme').click()`);
  await shot('desktop-dark.png');
  await go(URL0 + '?e'); ok((await ev(`document.documentElement.dataset.theme`)) === 'dark', 'the theme choice is remembered');

  await go(URL0 + '?s#selftest'); const st = await ev(`document.title`);
  ok(/hints solved 366\/366 from-partial 366\/366 bonus true/.test(st), 'page self-test solves all 366 puzzles by hints and labels 29 February as Bonus: ' + st);

  const net = requests.filter(u => !u.startsWith('file://' + __dirname) && !u.startsWith('data:') && u !== 'about:blank');
  ok(net.length === 0, 'no network requests: ' + net.join(' '));
  ok(problems.length === 0, 'no script errors: ' + problems.join(' | '));
  console.log(`${fails ? 'FAIL' : 'PASS'}: ${passes} checks passed, ${fails} failed. ${requests.length} requests, all to local files.`);
  chrome.kill(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERROR: ' + e.message); chrome.kill(); process.exit(1); });

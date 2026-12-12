// Copies core.js and puzzles.json into index.html between the marker comments. Run: node build.js
const fs = require('fs'), dir = __dirname + '/';
let html = fs.readFileSync(dir + 'index.html', 'utf8');
const put = (a, b, body) => { const i = html.indexOf(a), j = html.indexOf(b); if (i < 0 || j < i) throw new Error('marker missing: ' + a); html = html.slice(0, i + a.length) + '\n' + body + '\n' + html.slice(j); };
put('/*CORE-BEGIN*/', '/*CORE-END*/', fs.readFileSync(dir + 'core.js', 'utf8').trim());
put('<script id="data" type="application/json">', '</script><!--DATA-END-->', fs.readFileSync(dir + 'puzzles.json', 'utf8').trim());
fs.writeFileSync(dir + 'index.html', html);
console.log('index.html updated');

// Prüfstand für Türchen 10: spielt jedes Level in allen Zug-Reihenfolgen durch.
// Aufruf: node tools/test_pins.js [Level-Index] [v = ausführlich]
const E = require('../pins-engine.js');
const DT = 1 / 120;
function run(li, order) {
  const s = new E.Sim(li);
  for (let t = 0; t < 2 && !s.settled(); t += DT) s.step(DT); // Anfangsstapel setzen
  for (const id of order) {
    s.pull(id);
    for (let t = 0; t < 14; t += DT) { s.step(DT); if (t > 0.5 && s.settled()) break; }
  }
  return s.result();
}
function perms(a) { if (a.length <= 1) return [a]; const out = []; a.forEach((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).forEach(p => out.push([x].concat(p)))); return out; }
function subsets(a) { const out = []; for (let m = 1; m < (1 << a.length); m++) out.push(a.filter((_, i) => m & (1 << i))); return out; }
const only = process.argv[2] ? [parseInt(process.argv[2], 10)] : E.LEVELS.map((_, i) => i);
for (const li of only) {
  const L = E.LEVELS[li]; const ids = L.pins.map(p => p.id);
  const orders = []; subsets(ids).forEach(s => perms(s).forEach(p => orders.push(p)));
  const wins = [], lines = [];
  for (const o of orders) {
    const r = run(li, o);
    lines.push(o.join('>') + ': ' + (r.ok ? 'GEWONNEN ' + '★'.repeat(r.stars) : 'verloren') + ' (' + r.got + '/' + r.gifts + ' Geschenke, Kohle ' + r.coal + ', verbrannt ' + r.burned + ', geschreddert ' + r.shredded + ')');
    if (r.ok) wins.push(o.join('>'));
  }
  console.log('\n=== Level ' + (li + 1) + ' – ' + L.name + ' (Lösung gedacht: ' + L.solution + ')');
  console.log('Gewinnende Reihenfolgen: ' + wins.length + ' von ' + orders.length + ': ' + wins.join(' | '));
  if (process.argv[3]) lines.forEach(l => console.log('  ' + l));
}

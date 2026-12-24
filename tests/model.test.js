// Run: node tests/model.test.js
const M = require('../model.js');
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : fail++; if (!c) console.log('FAIL', name); };
const near = (a, b, tol, n) => ok(Math.abs(a - b) <= tol, `${n}: got ${a.toFixed(2)}, want ${b} ±${tol}`);

// 1. ISO 7029 values as tabulated in ISVR Technical Report 338, section 2.2 (median and worse quartile)
const F = [250, 500, 1000, 2000, 3000, 4000, 6000, 8000];
const special = []; // the cells that do not match within 1 dB, disclosed in the README
const T = {
  m: { 50: [[3,9],[4,9],[4,9],[7,17],[12,21],[16,27],[18,30],[23,36]],
       60: [[5,11],[6,12],[7,13],[12,21],[20,32],[28,42],[32,48],[39,58]],
       70: [[8,15],[9,16],[11,18],[19,30],[31,46],[43,62],[49,70],[60,'>80']] },
  f: { 50: [[3,8],[4,9],[4,9],[6,13],[8,15],[9,17],[12,22],[15,27]],
       60: [[5,11],[6,12],[7,13],[11,18],[13,22],[16,26],[21,34],[27,42]],
       70: [[8,15],[9,16],[11,18],[16,26],[20,31],[24,37],[32,48],[41,60]] } };
for (const sex in T) for (const age in T[sex]) T[sex][age].forEach(([med, q], i) => {
  near(M.ageLoss(F[i], +age, sex, 0), med, 1.01, `ISO median ${sex}${age} ${F[i]}Hz`);
  const mine = M.ageLoss(F[i], +age, sex, .6745);
  if (q === '>80') { ok(mine > 80, 'printed only as >80'); special.push(`men 70, 8 kHz: printed ">80", model ${mine.toFixed(1)}`); }
  else if (Math.abs(mine - q) > 1.01) { ok(sex + age + F[i] === 'm502000' && Math.abs(mine - q) < 3, `ISO quartile ${sex}${age} ${F[i]}Hz`); special.push(`men 50, 2 kHz: printed ${q}, model ${mine.toFixed(1)}`); }
  else ok(true);
});
ok(special.length === 2, 'exactly two cells are special');
console.log(`ISO 7029 table, ages 50-70: ${pass + fail - 1 - special.length} of 96 values match within 1 dB. The other two: ${special.join('; ')}`);

// 2. The house against what the US CPSC measured or concluded (2005, CPSC-ES-0503)
const shut = { dBedL: 1, dBedR: 1, dKitchen: 1, dLiving: 1 }, open = { dBedL: 0, dBedR: 0, dKitchen: 0, dLiving: 0 };
near(85 - M.pathLoss('hall', 'bedL', shut), 50, 5, 'one floor + closed door ~50 dBA');
near(M.pathLoss('landing', 'bedL', shut), 15, 5, 'light door closed costs 10-20 dB');
ok(M.pathLoss('kitchen', 'bedR', open) < M.pathLoss('kitchen', 'bedR', shut), 'closing doors is quieter');
ok(M.pathLoss('bedL', 'bedL', shut) === 0, 'same room loses nothing');

// 3. Sanity of the ear
const p = (age, sex = 'f', z = 0) => ({ age, sex, z }), S = M.ALARMS.std, L = M.ALARMS.low;
near(M.aWeight(1000), 0, .05, 'A-weight 1k'); near(M.aWeight(3150), 1.2, .15, 'A-weight 3.15k'); near(M.aWeight(500), -3.2, .15, 'A-weight 500');
near(M.heard(70, S, p(18), -20), 70, .01, 'young ear in silence hears the real level');
for (let a = 20; a < 90; a += 5) {
  ok(M.heard(65, S, p(a + 5), 25) <= M.heard(65, S, p(a), 25), 'older never hears more');
  ok(M.heard(65, S, p(a, 'm'), 25) <= M.heard(65, S, p(a, 'f'), 25) + 1e-9, 'men lose more highs');
}
ok(M.heard(68, L, p(80, 'm'), 25) > M.heard(68, S, p(80, 'm'), 25) + 10, 'low pitch helps an old ear a lot');
ok(M.heard(60, S, p(80), 55) < M.heard(60, S, p(80), 25), 'noise hides it');

// 4. Fixes
const s = { alarm: 'std', alarmRoom: 'hall', bed: 'bedR', doors: shut, linked: false, rated: 85, age: 80, sex: 'f', z: 0, noise: 25 };
const fx = M.fixes(s); ok(fx.length === 2 && fx[0].id === 'low', 'two fixes, low-pitch sounder is best');
ok(!fx.some(x => /open|strobe|swap/i.test(x.title)), 'never suggests opening the door, a strobe, or a product we could not find');
ok(M.evaluate({ ...s, linked: 'low' }).them > M.evaluate({ ...s, linked: 'same' }).them, 'bedside 520 Hz beats a second ordinary alarm');
ok(M.evaluate({ ...s, linked: 'low', age: 90, z: 1.2816, noise: 50 }).beyondData && !M.evaluate({ ...s, age: 70 }).beyondData, 'over 70 is flagged');
ok(M.verdict(54.9) === 'sleeps' && M.verdict(55) === 'maybe' && M.verdict(74.9) === 'maybe' && M.verdict(75) === 'loud', 'verdict limits');
console.log('default scene:', M.evaluate(s), fx.map(x => [x.id, +x.after.toFixed(1)]));

// 5. Listening: made-up recordings with noise
const R = 48000, rnd = (() => { let z = 7; return () => (z = z * 16807 % 2147483647) / 2147483647 - .5; })();
function make(f, kind, secs, noise, square) {
  const x = new Float32Array(R * secs);
  for (let i = 0; i < x.length; i++) {
    const t = i / R + .7; let on;
    if (kind === 'smoke') { const c = t % 4; on = c < 3 && c % 1 < .5; }
    else if (kind === 'co') { const c = t % 5.8; on = c < .8 && c % .2 < .1; } else on = true;
    const w = Math.sin(2 * Math.PI * f * i / R);
    x[i] = (on ? .2 * (square ? Math.sign(w) : w) : 0) + noise * rnd();
  }
  return x;
}
for (const f of [2900, 3100, 3400, 3850]) for (const n of [.01, .1]) {
  const r = M.analyse(make(f, 'smoke', 9, n), R); ok(r.ok && r.pattern === 'smoke', `smoke rhythm ${f} noise ${n}: ${r.pattern}`); near(r.pitch || 0, f, 5, 'pitch');
}
let r = M.analyse(make(520, 'smoke', 9, .05, true), R); near(r.pitch, 520, 4, '520 square'); ok(r.tones.length >= 3, '520 harmonics found'); ok(r.pattern === 'smoke', '520 rhythm');
r = M.analyse(make(3200, 'co', 12, .02), R); ok(r.pattern === 'co', 'CO rhythm: ' + r.pattern);
r = M.analyse(make(1000, 'on', 5, .02), R); ok(r.ok && r.pattern === 'other', 'steady tone is not an alarm rhythm');
r = M.analyse(make(1000, 'on', 5, .3).map(() => rnd()), R); ok(!r.ok, 'plain noise is refused');
r = M.analyse(new Float32Array(R * 3), R); ok(!r.ok, 'silence is refused');
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

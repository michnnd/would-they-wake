/* Would They Wake? - the sound model. No DOM in here, so it can be tested alone.
 * Every number has a source; see README "Where the numbers come from".      */
(function (root) {
  'use strict';

  // ---------- 1. Hearing and age: ISO 7029:2000 (ages 18-70; beyond 70 we extrapolate) ----------
  // median loss = a * (age - 18)^2 ; spread (worse side) = b + 0.445 * median
  const F = [125, 250, 500, 1000, 1500, 2000, 3000, 4000, 6000, 8000];
  const ISO = {
    m: { a: [.0030, .0030, .0035, .0040, .0055, .0070, .0115, .0160, .0180, .0220],
         b: [7.23, 6.67, 6.12, 6.12, 6.67, 7.23, 7.78, 8.34, 9.45, 10.56] },
    f: { a: [.0030, .0030, .0035, .0040, .0050, .0060, .0075, .0090, .0120, .0150],
         b: [6.67, 6.12, 6.12, 6.12, 6.67, 6.67, 7.23, 7.78, 8.90, 10.56] }
  };
  // Quietest tone a healthy young ear detects in free field, dB SPL (ISO 389-7, rounded)
  const QUIET = [22.1, 11.4, 4.4, 2.4, 2.4, -1.3, -5.8, -5.4, 4.3, 12.6];

  // straight line between table points on a log-frequency axis
  function lerpF(table, f) {
    if (f <= F[0]) return table[0];
    for (let i = 1; i < F.length; i++) if (f <= F[i]) {
      const t = Math.log(f / F[i - 1]) / Math.log(F[i] / F[i - 1]);
      return table[i - 1] + t * (table[i] - table[i - 1]);
    }
    return table[F.length - 1];
  }
  // z: 0 = typical for the age, 1.2816 = only 1 person in 10 hears worse
  function ageLoss(f, age, sex, z) {
    const y = Math.max(0, age - 18), c = ISO[sex];
    const med = lerpF(c.a, f) * y * y;
    return z ? med + z * (lerpF(c.b, f) + .445 * med) : med;
  }
  function aWeight(f) {
    const q = f * f;
    const r = 12194 ** 2 * q * q /
      ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2));
    return 20 * Math.log10(r) + 2;
  }

  // ---------- 2. The alarm: a list of tones, each { f, db } relative to the strongest ----------
  const ALARMS = {
    std: { name: 'Ordinary alarm', tones: [{ f: 3100, db: 0 }] },
    low: { name: 'Low-pitch alarm or bedside sounder (520 Hz)', // square wave: odd harmonics at 1/n
           tones: [1, 3, 5, 7, 9].map(n => ({ f: 520 * n, db: -20 * Math.log10(n) })) }
  };

  // ---------- 3. The house ----------
  // Rooms:  bedL | landing | bedR   (upstairs)
  //        kitchen | hall  | living (downstairs)
  const ROOMS = {
    bedL: 'Left bedroom', landing: 'Landing', bedR: 'Right bedroom',
    kitchen: 'Kitchen', hall: 'Hall', living: 'Living room'
  };
  const LINKS = [ // [room, room, door id or 'stairs']
    ['bedL', 'landing', 'dBedL'], ['landing', 'bedR', 'dBedR'],
    ['kitchen', 'hall', 'dKitchen'], ['hall', 'living', 'dLiving'], ['hall', 'landing', 'stairs']
  ];
  // Closing a door costs 9 dBA here. FSRI measured 17; CPSC gives 10 to 20 for a light door and measured 7 to 16 in homes.
  const LOSS = { open: 8, closed: 17, floor: 20 }; // dBA
  const pathLoss = (from, to, doors) => {
    const walk = (room, prev, sum) => {
      if (room === to) return sum;
      for (const [a, b, via] of LINKS) {
        const next = a === room ? b : b === room ? a : null;
        if (!next || next === prev) continue;
        const r = walk(next, room, sum + (via === 'stairs' ? LOSS.floor : doors[via] ? LOSS.closed : LOSS.open));
        if (r !== null) return r;
      }
      return null;
    };
    return walk(from, null, 0);
  };

  // ---------- 4. Background noise that hides tones ----------
  // Fan or AC noise falling 4 dB per octave, scaled to the chosen dBA.
  function maskSPL(f, noise) {
    const slope = x => -4 * Math.log2(x / 1000);
    let p = 0;
    for (let o = 63; o <= 8000; o *= 2) p += 10 ** ((slope(o) + aWeight(o)) / 10);
    return slope(f) + noise - 10 * Math.log10(p) - 5; // octave -> third octave
  }

  // ---------- 5. How loud it arrives for THIS ear ----------
  // Result is on a familiar scale: "as loud as N dBA would be to a healthy young ear in a silent room".
  // Quiet sounds vanish below the threshold; loud ones catch up (loudness recruitment),
  // modelled as a straight line from the raised threshold up to 100 dB.
  function heard(level, alarm, person, noise) {
    const normal = alarm.tones.map(t => t.db - lerpF(QUIET, t.f));
    const best = Math.max(...normal);
    let out = -Infinity;
    alarm.tones.forEach((t, i) => {
      const x = level + normal[i] - best;
      const lost = Math.min(95, Math.max(0,
        ageLoss(t.f, person.age, person.sex, person.z),
        maskSPL(t.f, noise) - lerpF(QUIET, t.f)));
      out = Math.max(out, x <= lost ? x - lost : 100 * (x - lost) / (100 - lost));
    });
    return out;
  }

  // Levels at the pillow, for unimpaired adults:
  //   ~50 dBA  the lowest that wakes one in silence        (US CPSC, 2005)
  //   55-60    "can awaken some adults" in low noise       (US CPSC, 2005)
  //   70       "required to wake most adults from sleep"   (US CPSC, 2005)
  //   75       minimum acceptable level for bedrooms       (National Research Council Canada, BPN 62)
  // Comparing loudness-to-this-ear with these levels is THIS PROJECT'S OWN ASSUMPTION, not a published method.
  const TARGET = 75, LEAST = 55, DATA_MAX_AGE = 70;
  const verdict = h => h >= TARGET ? 'loud' : h >= LEAST ? 'maybe' : h > 0 ? 'sleeps' : 'silent';

  // Everything that sounds: the main alarm, plus an optional second one in the bedroom.
  // linked: false | 'same' (another alarm like the main one) | 'low' (a 520 Hz alarm or bedside sounder)
  function sources(s, alarms) {
    const all = alarms || ALARMS, main = all[s.alarm] || ALARMS.std;
    const list = [{ room: s.alarmRoom, alarm: main }];
    if (s.linked) list.push({ room: s.bed, alarm: s.linked === 'low' ? ALARMS.low : main });
    return list;
  }
  // The source this person hears best in a room
  function loudest(room, s, person, alarms) {
    return sources(s, alarms).map(src => {
      const level = s.rated - pathLoss(src.room, room, s.doors);
      return { level, alarm: src.alarm, heard: heard(level, src.alarm, person, s.noise) };
    }).reduce((a, b) => b.heard > a.heard ? b : a);
  }
  function evaluate(s, alarms) {
    const t = loudest(s.bed, s, s, alarms), y = loudest(s.bed, s, { age: 25, sex: s.sex, z: 0 }, alarms);
    return { level: t.level, them: t.heard, you: y.heard, verdict: verdict(t.heard), youVerdict: verdict(y.heard),
             beyondData: s.age > DATA_MAX_AGE };
  }
  // Single changes worth making. Opening the bedroom door is deliberately NOT offered:
  // it is louder, but a closed door holds back fire and smoke. Swapping the main alarm for a 520 Hz one is not
  // offered either: we found no home smoke alarm with that sounder built in, only separate units.
  function fixes(s, alarms) {
    const now = evaluate(s, alarms).them, list = [];
    const add = (id, title, patch) => list.push({ id, title, patch, after: evaluate({ ...s, ...patch }, alarms).them });
    if (!s.linked && s.alarmRoom !== s.bed) add('link', 'Add a linked alarm inside the bedroom', { linked: 'same' });
    if (s.linked !== 'low' && s.alarm !== 'low') add('low', 'Add a linked low-pitch alarm or bedside sounder (520 Hz) in the bedroom', { linked: 'low' });
    return list.filter(x => x.after > now + 1).sort((a, b) => b.after - a.after);
  }

  // ---------- 6. Listening: find an alarm's pitch and beep rhythm in recorded sound ----------
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const w = -2 * Math.PI / len;
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(w * k), s = Math.sin(w * k);
        for (let i = k; i < n; i += len) {
          const j = i + len / 2, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c;
          re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
        }
      }
    }
  }
  function spectrum(x, start, n) {
    const re = new Float64Array(n), im = new Float64Array(n), out = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) re[i] = (x[start + i] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
    fft(re, im);
    for (let i = 0; i < n / 2; i++) out[i] = re[i] * re[i] + im[i] * im[i];
    return out;
  }
  function analyse(x, rate) {
    const N = 4096, hop = 2048, bin = rate / N;
    const lo = Math.ceil(300 / bin), hi = Math.floor(Math.min(8000, rate / 2 - 200) / bin);
    const sum = new Float64Array(N / 2);
    for (let i = 0; i + N <= x.length; i += hop) { const s = spectrum(x, i, N); for (let k = 0; k < sum.length; k++) sum[k] += s[k]; }
    let pk = lo, total = 0;
    for (let k = lo; k <= hi; k++) { total += sum[k]; if (sum[k] > sum[pk]) pk = k; }
    let near = 0;
    for (let k = pk - 3; k <= pk + 3; k++) near += sum[k];
    const floor = Array.from(sum.slice(lo, hi)).sort((a, b) => a - b)[(hi - lo) >> 1];
    // an alarm is a sharp spike far above everything else; speech and hiss are not
    const snr = 10 * Math.log10(sum[pk] / (floor || 1e-20));
    if (!total || snr < 25 || near / total < .3) return { ok: false, snr };
    const tones = [];
    for (let k = lo + 1; k < hi; k++) {
      if (sum[k] <= sum[k - 1] || sum[k] < sum[k + 1]) continue;
      const db = 10 * Math.log10(sum[k] / sum[pk]);
      if (db < -26 || 10 * Math.log10(sum[k] / (floor || 1e-20)) < 20) continue;
      if (tones.some(t => Math.abs(t.k - k) < 8 && t.db >= db)) continue;
      const A = Math.log(sum[k - 1] || 1e-30), B = Math.log(sum[k]), C = Math.log(sum[k + 1] || 1e-30);
      tones.push({ k, f: (k + .5 * (A - C) / (A - 2 * B + C)) * bin, db });
    }
    tones.sort((a, b) => b.db - a.db);
    const f0 = tones[0].f;

    // Rhythm: energy at the main pitch every 20 ms
    const step = Math.round(rate * .02), env = [];
    const w = 2 * Math.cos(2 * Math.PI * f0 / rate);
    for (let i = 0; i + step <= x.length; i += step) {
      let a = 0, b = 0; for (let j = 0; j < step; j++) { const c = x[i + j] + w * a - b; b = a; a = c; }
      env.push(a * a + b * b - w * a * b);
    }
    const top = env.slice().sort((a, b) => b - a)[Math.floor(env.length * .02)] || 0;
    const runs = [];
    env.forEach(e => { const on = e > top * .1, l = runs[runs.length - 1]; l && l.on === on ? l.n++ : runs.push({ on, n: 1 }); });
    const inner = runs.slice(1, -1).map(r => ({ on: r.on, s: r.n * .02 }));
    const groups = []; let c = 0;
    runs.forEach((r, i) => { if (r.on) c++; else if (i && r.n * .02 > 1.1) { groups.push(c); c = 0; } });
    if (c) groups.push(c);
    const ons = inner.filter(r => r.on).map(r => r.s).sort((a, b) => a - b), med = ons[ons.length >> 1] || 0;
    let pattern = 'other';
    if (groups.includes(3) && med > .35 && med < .7) pattern = 'smoke';
    else if (groups.includes(4) && med > .05 && med < .2) pattern = 'co';
    return { ok: true, snr, pitch: f0, tones: tones.slice(0, 6).map(({ f, db }) => ({ f, db })), pattern };
  }

  const api = { ageLoss, aWeight, heard, verdict, evaluate, fixes, loudest, pathLoss, analyse, maskSPL,
                ROOMS, ALARMS, LOSS, TARGET, LEAST, DATA_MAX_AGE };
  if (typeof module !== 'undefined') module.exports = api; else root.Model = api;
})(this);

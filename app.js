(function () {
  'use strict';
  const M = window.Model, $ = id => document.getElementById(id);
  const alarms = { ...M.ALARMS };
  const START = { alarm: 'std', alarmRoom: 'landing', bed: 'bedR', linked: false, rated: 85, age: 80, sex: 'm', z: 0, noise: 20,
                  doors: { dBedL: true, dBedR: true, dKitchen: true, dLiving: true } };
  let s = structuredClone(START), ears = 'them', playing = false;

  // ---------- the house drawing ----------
  const NS = 'http://www.w3.org/2000/svg';
  const X = { bedL: [14, 118], landing: [134, 92], bedR: [228, 118], kitchen: [14, 118], hall: [134, 92], living: [228, 118] };
  const Y = r => (r === 'bedL' || r === 'landing' || r === 'bedR') ? 62 : 158, H = 92;
  const DOORS = { dBedL: [133, 62, 'left bedroom'], dBedR: [227, 62, 'right bedroom'], dKitchen: [133, 158, 'kitchen'], dLiving: [227, 158, 'living room'] };
  const el = (n, a, parent, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; (parent || $('house')).append(e); return e; };
  const roomEl = {}, labelEl = {}, doorEl = {};
  el('path', { d: 'M4 62 L180 8 L356 62 Z', fill: '#0b181d', stroke: '#36525d' });
  for (const r in X) {
    roomEl[r] = el('rect', { class: 'room', x: X[r][0], y: Y(r), width: X[r][1], height: H, fill: '#1c343d' });
    labelEl[r] = el('text', { x: X[r][0] + 6, y: Y(r) + H - 6 }, null, M.ROOMS[r]);
  }
  el('path', { d: 'M165 249 v-12 h8 v-12 h8 v-12 h8 v-12 h8 v-12 h8 v-12 h8 v-12 h8', fill: 'none', stroke: '#0b181d', 'stroke-width': 3, opacity: .55 });
  el('path', { d: 'M12 62 V251 H348 V62 M12 156 H190 M224 156 H348', fill: 'none', stroke: '#0b181d', 'stroke-width': 5 });
  for (const d in DOORS) {
    const [x, y, name] = DOORS[d], g = el('g', { class: 'door', role: 'button', tabindex: 0 });
    el('rect', { x: x - 22, y: y + 26, width: 44, height: 66, fill: 'transparent' }, g);
    el('rect', { x: x - 2, y, width: 4, height: 34, fill: '#0b181d' }, g);
    const leaf = el('path', { fill: '#f3efe2', stroke: '#0b181d' }, g);
    doorEl[d] = { g, leaf, x, y: y + 34, name };
    const flip = () => { s.doors[d] = !s.doors[d]; draw(); };
    g.addEventListener('click', flip);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  }
  const bed = el('g', { class: 'drag', id: 'bedIcon' });
  const second = el('g', { id: 'linkedIcon' }), alarmIcon = el('g', { class: 'drag', id: 'alarmIcon' });
  for (const g of [second, alarmIcon]) {
    el('circle', { r: 21, cy: 6, fill: 'transparent' }, g);
    el('path', { d: 'M-15 13 a16 16 0 0 0 30 0 M-21 16 a23 23 0 0 0 42 0', fill: 'none', stroke: '#0b181d', 'stroke-width': 2, opacity: .7, class: 'wave' }, g);
    el('path', { d: 'M-13 -1 h26 l-4 9 h-18 z', fill: '#fff', stroke: '#0b181d', 'stroke-width': 1.5 }, g);
    el('circle', { r: 2, cy: 4, fill: '#d8341a' }, g);
  }
  // The figure never sits up: this is an estimate, so the most it shows is open eyes.
  function drawBed(v) {
    bed.replaceChildren();
    el('rect', { x: -36, y: -34, width: 72, height: 44, fill: 'transparent' }, bed);
    el('path', { d: 'M-34 -20 V8 M-34 2 H34 M34 -6 V8', stroke: '#0b181d', 'stroke-width': 4, 'stroke-linecap': 'round' }, bed);
    el('rect', { x: -31, y: -8, width: 18, height: 8, rx: 3, fill: '#fff', stroke: '#0b181d' }, bed);
    el('circle', { cx: -20, cy: -13, r: 9, fill: '#f0c9a4', stroke: '#0b181d' }, bed);
    const shut = x => el('path', { d: `M${x - 2} -14 q2 2 4 0`, fill: 'none', stroke: '#0b181d', 'stroke-width': 1.4 }, bed);
    const open = x => { el('circle', { cx: x, cy: -14, r: 2.5, fill: '#fff', stroke: '#0b181d', 'stroke-width': .8 }, bed); el('circle', { cx: x, cy: -14, r: 1.1, fill: '#0b181d' }, bed); };
    (v === 'loud' ? open : shut)(-23.5); (v === 'loud' || v === 'maybe' ? open : shut)(-16.5);
    el('path', { d: 'M-12 0 q0 -14 14 -14 h18 q12 0 12 14 z', fill: '#4f8fa3', stroke: '#0b181d' }, bed);
  }
  function mix(t) { // sound shown as light
    const a = [28, 52, 61], b = [255, 197, 61]; t = Math.max(0, Math.min(1, t));
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
  }

  // ---------- words ----------
  const them = () => s.sex === 'm' ? 'He' : 'She';
  const isCO = () => s.alarm === 'mine' && alarms.mine.kind === 'co';
  const LINE = {
    silent: p => `${p} may not hear it at all.`, sleeps: p => `${p} could sleep through it.`,
    maybe: p => `${p} might wake.`, loud: p => `${p} is more likely to wake.`
  };
  const YOU = { silent: 'You may not hear it at all.', sleeps: 'You could sleep through it.', maybe: 'You might wake.', loud: 'You are more likely to wake.' };
  function why(e) {
    const n = Math.max(0, Math.round(ears === 'you' ? e.you : e.them)), lv = Math.round(e.level);
    if (ears === 'you') return `${lv} dBA reaches the pillow. To a 25-year-old ear it is as loud as ${n}.`;
    if (n < 1) return `${lv} dBA reaches the pillow, too quiet for this ear to pick up. The target is ${M.TARGET}.`;
    return `${lv} dBA reaches the pillow. To this ear it is ${lv - n < 12 ? '' : 'only '}as loud as ${n}. ${n >= M.TARGET ? `Reaches the ${M.TARGET} target in this estimate.` : `The target is ${M.TARGET}.`}`;
  }

  function draw() {
    const e = M.evaluate(s, alarms), v = ears === 'you' ? e.youVerdict : e.verdict;
    $('verdict').textContent = ears === 'you' ? YOU[v] : LINE[v](them());
    $('verdict').dataset.v = v; $('why').textContent = why(e);
    $('beyond').hidden = ears === 'you' || !e.beyondData || isCO();
    $('beyond').textContent = `Age ${s.age}: beyond the published data (18 to ${M.DATA_MAX_AGE})`;
    if (isCO()) {
      $('verdict').textContent = 'That sounds like a carbon monoxide alarm.'; $('verdict').dataset.v = 'co';
      $('why').textContent = 'It beeps in fours, not threes. It does not detect smoke, so there is no smoke-alarm result here. If it sounds when nobody is testing it, get everyone outside and call emergency services.';
    }
    $('play').disabled = playing || isCO();
    $('earYou').setAttribute('aria-pressed', ears === 'you'); $('earThem').setAttribute('aria-pressed', ears === 'them');
    $('earThem').innerHTML = `${s.sex === 'm' ? 'His' : 'Her'} ears <small>age ${s.age}</small>`;
    const person = ears === 'you' ? { age: 25, sex: s.sex, z: 0 } : s;
    for (const r in X) {
      const h = M.loudest(r, s, person, alarms).heard, t = (h - 18) / 62;
      roomEl[r].setAttribute('fill', mix(t)); labelEl[r].setAttribute('fill', t > .45 ? '#12242b' : '#c6d3d6');
    }
    for (const d in doorEl) {
      const { g, leaf, x, y, name } = doorEl[d], c = s.doors[d];
      leaf.setAttribute('d', c ? `M${x - 3} ${y} h6 v58 h-6 z` : `M${x} ${y} l17 7 v55 l-17 -4 z`);
      g.setAttribute('aria-label', `Door to ${name}, ${c ? 'closed' : 'open'}`); g.setAttribute('aria-pressed', !c);
    }
    const mid = r => X[r][0] + X[r][1] / 2;
    alarmIcon.setAttribute('transform', `translate(${mid(s.alarmRoom)} ${Y(s.alarmRoom) + 4})`);
    second.setAttribute('transform', `translate(${mid(s.bed) + (s.bed === s.alarmRoom ? 36 : 0)} ${Y(s.bed) + 4})`);
    second.style.display = s.linked ? '' : 'none';
    drawBed(isCO() ? 'sleeps' : v);
    bed.setAttribute('transform', `translate(${mid(s.bed)} ${Y(s.bed) + 65})`);
    for (const id of ['sex', 'z', 'noise', 'alarm']) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === String(s[id]));
    $('age').value = s.age; $('ageOut').textContent = s.age; $('alarmRoom').value = s.alarmRoom; $('bed').value = s.bed;

    const fx = isCO() ? [] : M.fixes(s, alarms), done = e.verdict === 'loud';
    $('fixHead').textContent = isCO() ? 'Next step' : done ? `Reaches the ${M.TARGET} target in this estimate` : 'What could help';
    const tag = { silent: 'May not hear it', sleeps: 'Could sleep on', maybe: 'Might wake', loud: 'More likely to wake' };
    const para = t => { const p = document.createElement('p'); p.textContent = t; return p; }, out = [];
    if (isCO()) out.push(para('Listen again next to your smoke alarm, or choose another alarm type above.'));
    else if (done) out.push(para('Now test it for real. Ask the person who sleeps there to listen from the pillow, hearing aids out. Hearing it awake does not prove it would wake them.'));
    else {
      for (const f of fx) {
        const b = document.createElement('button'), vv = M.verdict(f.after);
        b.className = 'fix'; b.dataset.v = vv; b.dataset.fix = f.id;
        b.innerHTML = `<b>${f.title}</b><em>${tag[vv]}</em><span>Loudness to this ear: ${Math.max(0, Math.round(e.them))} → ${Math.max(0, Math.round(f.after))}. Tap to try.</span>`;
        b.onclick = () => { Object.assign(s, f.patch); ears = 'them'; draw(); $('verdict').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
        out.push(b);
      }
      if (!fx.length || fx[0].after < M.TARGET) out.push(para('Sound alone may not be enough here. Ask about a bed or pillow shaker that the alarm sets off. In one study of adults with hearing loss, shakers woke 80 to 84%.'));
    }
    $('fixes').replaceChildren(...out);
    $('unlink').hidden = !s.linked;
    $('unlink').textContent = s.linked === 'low' ? 'Remove the low-pitch sounder' : 'Remove the bedroom alarm';
  }

  // ---------- controls ----------
  for (const id of ['sex', 'z', 'noise', 'alarm']) $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    s[id] = id === 'sex' || id === 'alarm' ? b.dataset.v : +b.dataset.v; draw();
  });
  $('age').addEventListener('input', e => { s.age = +e.target.value; ears = 'them'; draw(); });
  for (const id of ['alarmRoom', 'bed']) {
    for (const r in M.ROOMS) $(id).append(new Option(M.ROOMS[r], r));
    $(id).addEventListener('change', e => { s[id] = e.target.value; draw(); });
  }
  $('earYou').onclick = () => { ears = 'you'; draw(); };
  $('earThem').onclick = () => { ears = 'them'; draw(); };
  $('unlink').onclick = () => { s.linked = false; ears = 'them'; draw(); };
  $('reset').onclick = () => { s = structuredClone(START); ears = 'them'; draw(); scrollTo(0, 0); };

  function dragger(g, key) {
    let on = false;
    g.addEventListener('pointerdown', e => { on = true; g.setPointerCapture(e.pointerId); e.preventDefault(); });
    g.addEventListener('pointermove', e => {
      if (!on) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform($('house').getScreenCTM().inverse());
      const r = Object.keys(X).find(r => p.x >= X[r][0] && p.x < X[r][0] + X[r][1] && p.y >= Y(r) && p.y < Y(r) + H);
      if (r && r !== s[key]) { s[key] = r; draw(); }
    });
    for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, () => { on = false; });
  }
  dragger(alarmIcon, 'alarmRoom'); dragger(bed, 'bed');

  // ---------- sound out ----------
  // Three-beep smoke rhythm. Each tone is turned down by exactly what the model says this ear loses.
  let ctx;
  const audio = () => (ctx = ctx || new (window.AudioContext || window.webkitAudioContext)());
  function beep(to, at, who) {
    const { alarm: a, level } = M.loudest(s.bed, s, who, alarms);
    let peak = 0;
    for (const t of a.tones) {
      const h = M.heard(level + t.db, { tones: [{ f: t.f, db: 0 }] }, who, s.noise);
      if (h <= 0) continue;
      const g = .5 * 10 ** ((h - 85) / 20), o = to.createOscillator(), v = to.createGain();
      peak += g; o.frequency.value = t.f; v.gain.value = 0;
      for (let i = 0; i < 3; i++) { const q = at + i; v.gain.setValueAtTime(0, q); v.gain.linearRampToValueAtTime(g, q + .01); v.gain.setValueAtTime(g, q + .49); v.gain.linearRampToValueAtTime(0, q + .5); }
      o.connect(v).connect(to.destination); o.start(at); o.stop(at + 3);
    }
    return peak;
  }
  $('play').onclick = async () => {
    const b = $('play'); b.disabled = playing = true;
    const ring = () => { $('house').classList.remove('ringing'); void $('house').getBoundingClientRect(); $('house').classList.add('ringing'); };
    try {
      const c = audio(); await c.resume();
      // Follow the audio clock, not the wall clock: sound can start well after it is asked for.
      const nap = () => new Promise(r => setTimeout(r, 30));
      const until = async at => { while (c.currentTime - (c.outputLatency || 0) < at) await nap(); };
      const c0 = c.currentTime; await until(c0 + .05);
      const t = c.currentTime + .15;
      ears = 'you'; draw(); $('playNote').textContent = 'Now: your ears, age 25.';
      ring(); beep(c, t, { age: 25, sex: s.sex, z: 0 }); await until(t + 3.2);
      ears = 'them'; draw(); $('playNote').textContent = `Now: ${s.sex === 'm' ? 'his' : 'her'} ears, age ${s.age}. The alarm is still sounding.`;
      const t2 = c.currentTime + .15; ring(); beep(c, t2, s); await until(t2 + 3.2);
      $('playNote').textContent = 'Same alarm, same pillow. Phone speakers vary, so trust the difference, not the exact loudness.';
    } catch (err) { $('playNote').textContent = 'This browser would not play sound: ' + err.message; }
    $('house').classList.remove('ringing'); playing = false; b.disabled = isCO();
  };

  // ---------- sound in ----------
  $('listen').onclick = async () => {
    const b = $('listen'), name = b.textContent, note = $('listenNote'), say = t => { note.textContent = t; };
    if (!navigator.mediaDevices) return say('The microphone needs a secure (https) page. Open the online version to use this.');
    let stream; b.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const c = audio(); await c.resume();
      const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 32768; src.connect(an);
      const secs = 9, all = new Float32Array(Math.ceil(c.sampleRate * secs)), buf = new Float32Array(an.fftSize);
      // copy the newest samples out of the analyser until the recording is full
      let got = 0, last = c.currentTime; const t0 = last;
      while (got < all.length) {
        await new Promise(r => setTimeout(r, 120));
        const now = c.currentTime, n = Math.min(buf.length, Math.round((now - last) * c.sampleRate), all.length - got);
        an.getFloatTimeDomainData(buf); all.set(buf.subarray(buf.length - n), got); got += n; last = now;
        b.textContent = `Listening… ${Math.max(0, Math.ceil(secs - (now - t0)))}`;
      }
      const r = M.analyse(all, c.sampleRate);
      if (!r.ok) say('No clear alarm tone found. Hold the phone a metre or two away and keep the test button pressed.');
      else {
        alarms.mine = { name: 'Your alarm', tones: r.tones, kind: r.pattern }; s.alarm = 'mine'; $('alarm').querySelector('[data-v=mine]').hidden = false;
        const hz = Math.round(r.pitch / 10) * 10;
        const kind = { smoke: 'It beeps in threes, the smoke pattern.', co: 'It beeps in quick fours, the carbon monoxide pattern. That is not a smoke alarm, so test your smoke alarm separately.', other: 'The rhythm was not a clear smoke pattern, so check it is the right device.' }[r.pattern];
        say(`Your alarm sings at ${hz.toLocaleString('en')} Hz. ${kind} ${hz > 2000 ? 'High pitches are the first thing ageing ears lose.' : 'That is a low pitch, which older ears keep longer.'} Loudness is assumed to be the standard 85 dBA.`);
        ears = 'them'; draw();
      }
    } catch (err) { say(err.name === 'NotAllowedError' ? 'The microphone is blocked. You can still choose an alarm type above.' : 'Could not listen: ' + err.message); }
    if (stream) stream.getTracks().forEach(t => t.stop());
    b.textContent = name; b.disabled = false;
  };

  draw();
  window.__state = () => ({ ...s, ears, ...M.evaluate(s, alarms) }); // read-only hook for the browser tests
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

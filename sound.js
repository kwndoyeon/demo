/* ============================================================
 *  상세표 사진 호버 소리 — 장소 이름에 맞는 주변 소리를 브라우저에서 직접 만들어 재생 (Web Audio, 파일 없음)
 *   Sound.play('강남역 사거리 밤', true)  → 그 장소 소리 (night = 밤 사진이면 true)
 *   Sound.stop()                          → 천천히 줄어들며 멈춤
 *   기본은 소리 켜짐. 단, 브라우저는 페이지를 한 번이라도 클릭(또는 키 입력)하기 전에는 소리를 막음
 *
 *  소리 만드는 법: 장소 이름에서 ① 장소 종류(SCENE) 하나 + ② 덧붙는 소리(EXTRA, 여러 개)를 고르고,
 *                 ③ 장소 이름마다 음 높이·빠르기·멜로디 등을 조금씩 다르게 해서 같은 종류라도 다르게 들리게 함
 *  실제 녹음: REC / SCENE_REC 표 — 지하철역·사람 많은 곳·식당·분수 등은 freesound.org 의 서울·한국 현장 녹음을 깔고,
 *             그 위에 장소별 소리(차임·새·차 등)를 얹음
 *  직접 녹음 파일을 쓰려면 config.js 에 soundFiles: { platform: 'sounds/platform.mp3', ... } (이름은 SCENES 참고)
 * ============================================================ */
const Sound = (() => {
  /* ① 장소 종류 (위에서부터 먼저 맞는 것) */
  const SCENES_BY = [
    ['runway',    /활주로|계류장/],
    ['airport',   /공항(?!철도|역)|출국장|청사/],
    ['gate',      /개찰구/],
    ['platform',  /승강장|스크린도어|열차|기차역|철도/],
    ['hall',      /대합실|환승센터|로비|역사(?!관|한|전)/],
    ['exit',      /출구|출입구/],
    ['busstop',   /정류장|승차장/],
    ['crosswalk', /횡단보도|교차로|사거리/],
    ['fishmarket',/수산|횟감|새우/],
    ['market',    /시장|반찬|젓갈|메주|약재/],
    ['foodalley', /먹자골목|포차/],
    ['terminal',  /터미널|고투몰/],
    ['traffic',   /대로|도로|간선|차량|경인로|선릉로|언주로|대로변/],
    ['bridge',    /철교|대교|다리/],
    ['fountain',  /분수/],
    ['river',     /한강|천|호수/],
    ['amusement', /롯데월드(?!타워)|놀이동산/],
    ['stadium',   /야구장|경기장|운동장/],
    ['rink',      /아이스링크/],
    ['sky',       /전망대|서울스카이|타워|옥탑|전망/],
    ['library',   /도서관|박물관|전시관/],
    ['mall',      /몰|백화점|코엑스|더현대|메가박스|DDP|매장/],
    ['office',    /업무지구|디지털단지|빌딩|오피스|씨드큐브|IFC|국회|의료원|주민센터/],
    ['zoo',       /동물원/],
    ['park',      /공원|숲|식물원|정원|수목원|꽃밭|억새|해바라기|벚꽃/],
    ['mountain',  /산$|산 |산·|산성|둘레길|등산로|백운대|비봉|성곽/],
    ['temple',    /길상사|극락전|사찰|절$/],
    ['palace',    /궁|한옥|현충원|형무소|홍릉|광화문/],
    ['campus',    /대학|캠퍼스|고려대|연세대|서울대|경희대|이화여대|본관|언더우드|백양로|ECC|시계탑|국제교육원/],
    ['academy',   /학원가/],
    ['station',   /역(?!사)(?!.*주택가)/],
    ['cafe',      /카페/],
    ['bar',       /술집|밤거리|대보름/],
    ['shopstreet',/조명가게|카메라 가게|가게|쌈지길|인사동|명동/],
    ['street',    /홍대|거리|골목|이태원|성수|연남|신촌|을지로|보광로|와우산로|어울마당로/],
    ['home',      /주택가|아파트|동$|마을|단지/],
  ];
  /* ② 덧붙는 소리 */
  const EXTRAS_BY = [
    ['rush',   /출근길|퇴근길/],
    ['sunset', /해질녘|노을|일출|저녁/],
    ['snow',   /눈길/],
    ['cat',    /고양이/],
    ['bloom',  /벚꽃|꽃/],
    ['bell',   /시계탑/],
    ['bike',   /자전거/],
    ['closed', /문 닫은/],
    ['phone',  /공중전화/],
    ['late',   /자정|심야/],
  ];
  const sceneOf = place => (SCENES_BY.find(([, re]) => re.test(place)) || ['city'])[0];
  const extrasOf = place => EXTRAS_BY.filter(([, re]) => re.test(place)).map(([k]) => k);
  const lineOf = place => { const m = place.match(/(\d)호선/); return m ? +m[1] : null; };

  /* 장소 이름 → 고정 난수 (같은 장소는 늘 같은 소리, 다른 장소는 다르게) */
  function rngFor(str) {
    let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  /* ── 실제 녹음 (freesound.org, CC BY — 출처는 페이지 아래·README) ──
     브라우저가 freesound 미리듣기 파일을 바로 재생. 파일이 안 열리면 만든 소리만 남 */
  const fs = (id, user) => [`https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${user}-hq.mp3`,
                            `https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${user}-lq.mp3`];
  const REC = {
    subway:     fs(180893, 1593271),   // 한국 지하철역 — 열차 접근·도착 안내 방송 (puterijessica)
    crowd:      fs(168033, 1037961),   // 서울 야외 축제 — 사람들 웅성거림·줄 서기 (ultradust)
    restaurant: fs(167732, 1037961),   // 삼성동 식당 점심시간 — 말소리·그릇 (ultradust)
    fountain:   fs(168031, 1037961),   // 서울 도심 분수 (ultradust)
    train:      fs(167737, 1037961),   // 서울 지하철 4호선 객차 사이 — 덜컹·끼익 (ultradust)
  };
  /* 장소 종류 → [녹음, 크기, 만든 소리도 같이 낼지] */
  const SCENE_REC = {
    platform: ['subway', 1, false], hall: ['subway', 0.8, false], gate: ['subway', 0.7, true], station: ['subway', 0.8, false],
    exit: ['subway', 0.4, true], terminal: ['crowd', 0.6, true],
    street: ['crowd', 0.75, true], shopstreet: ['crowd', 0.7, true], market: ['crowd', 0.9, true], fishmarket: ['crowd', 0.85, true],
    mall: ['crowd', 0.6, true], amusement: ['crowd', 0.8, true], zoo: ['crowd', 0.5, true], stadium: ['crowd', 0.7, true],
    campus: ['crowd', 0.45, true], academy: ['crowd', 0.5, true], palace: ['crowd', 0.35, true], sky: ['crowd', 0.3, true],
    airport: ['crowd', 0.55, true], rink: ['crowd', 0.4, true], busstop: ['crowd', 0.3, true], crosswalk: ['crowd', 0.35, true],
    foodalley: ['restaurant', 0.9, true], bar: ['restaurant', 0.85, true], cafe: ['restaurant', 0.6, true], office: ['restaurant', 0.25, true],
    fountain: ['fountain', 0.9, false], bridge: ['train', 0.45, true],
  };
  /* 장소별 예외 (장소 이름으로) — 녹음 속 안내 방송 역 이름이 안 맞는 곳 등 */
  const PLACE_REC = [
    [/김포공항역|청량리역 (1호선 |지하 )?승강장|청량리역 승강장/, ['train', 0.5, true]],    // 지하철역 녹음의 안내 방송(신논현…)이 안 맞아서 → 열차 소리 + 만든 승강장 소리
    [/신촌역 7번 출구/, [null, 0, true]],                                                   // 출구: 녹음 없이 만든 소리(차·발소리·에스컬레이터)만
  ];
  const NIGHT_QUIET = { campus: 0.4, zoo: 0, palace: 0.3 };   // 밤엔 사람 소리 줄임
  const recStart = (B, key, vol) => {
    const urls = REC[key]; if (!urls) return null;
    const a = new Audio(); a.preload = 'auto'; a.loop = true; a.volume = 0;
    let k = 0; a.onerror = () => { if (++k < urls.length) { a.src = urls[k]; a.play().catch(() => {}); } };
    a.src = urls[0];
    a.addEventListener('loadedmetadata', () => { if (isFinite(a.duration) && a.duration > 20) a.currentTime = B.r() * (a.duration - 15); }, { once: true });   // 장소마다 다른 부분부터
    a.play().catch(() => {});
    let v = 0; const tgt = Math.min(1, vol); const fade = setInterval(() => { v = Math.min(tgt, v + tgt / 8); a.volume = v; if (v >= tgt) clearInterval(fade); }, 40);
    B.timers.push(fade); return a;
  };
  let ctx = null, master = null, on = true, cur = null;
  const noiseBuf = {};
  function noise(type) {                       // 2초짜리 잡음 (white · pink · brown)
    if (noiseBuf[type]) return noiseBuf[type];
    const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w;
      else if (type === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
      else { b0 = 0.997 * b0 + 0.03 * w; b1 = 0.985 * b1 + 0.04 * w; b2 = 0.95 * b2 + 0.1 * w; d[i] = (b0 + b1 + b2 + w * 0.1) * 0.6; }
    }
    return (noiseBuf[type] = b);
  }

  /* ── 소리 재료 ── (모두 bag.out 으로, 멈출 때 쓸 노드·타이머는 bag 에) */
  function bed(B, type, f, q, gain, kind = 'lowpass') {          // 계속 깔리는 잡음
    const s = ctx.createBufferSource(); s.buffer = noise(type); s.loop = true; s.playbackRate.value = 0.9 + B.r() * 0.2;
    const fl = ctx.createBiquadFilter(); fl.type = kind; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(fl).connect(g).connect(B.out); s.start(0, B.r() * 1.5); B.nodes.push(s);
    return { s, fl, g };
  }
  function lfo(B, param, rate, depth) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(); B.nodes.push(o);
  }
  function drone(B, f, gain, type = 'sine') {                     // 계속 나는 낮은 음
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = gain;
    o.connect(g).connect(B.out); o.start(); B.nodes.push(o); return { o, g };
  }
  function every(B, min, max, fn, first = 0.6) {                  // 가끔씩 나는 소리
    const tick = () => { if (B.dead) return; fn(); B.timers.push(setTimeout(tick, (min + B.r() * (max - min)) * 1000)); };
    B.timers.push(setTimeout(tick, B.r() * min * 1000 * first));
  }
  const later = (B, sec, fn) => B.timers.push(setTimeout(() => !B.dead && fn(), sec * 1000));
  function tone(B, f, t0, dur, gain, type = 'sine', f2) {         // 짧은 음
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(B.out); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(B, f, q, dur, gain, type = 'white', f2, atk = 0.3) {   // 짧은 잡음
    const s = ctx.createBufferSource(); s.buffer = noise(type);
    const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q;
    const g = ctx.createGain(), t = ctx.currentTime;
    fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(B.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const pick = (B, a) => a[Math.floor(B.r() * a.length)];
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);

  /* 자주 쓰는 소리 묶음 */
  /* 웅성웅성: 멀리 섞인 소리만 살짝 (사람 말소리는 실제 녹음 REC 으로) */
  const babble = (B, gain, center = 700) => {
    const b = bed(B, 'pink', center * (0.8 + B.r() * 0.4), 0.8, gain * 0.35, 'bandpass');
    lfo(B, b.fl.frequency, 2.5 + B.r() * 1.5, 220); lfo(B, b.g.gain, 1.3 + B.r(), gain * 0.15);
  };

  const steps = (B, gain, rate = 0.45) => every(B, rate * 0.7, rate * 1.3, () => burst(B, 1800 + Math.random() * 1500, 4, 0.06, gain, 'white', null, 0.1));
  const bird = (B, kind) => {
    const f = kind ? kind : 2400 + Math.random() * 2600, n = 2 + (Math.random() * 5 | 0), up = Math.random() < 0.5;
    for (let k = 0; k < n; k++) tone(B, f * (1 + k * 0.03), k * (0.08 + Math.random() * 0.06), 0.07, 0.045, 'sine', f * (up ? 1.35 : 0.75));
  };
  const birds = (B, a, b) => { const sp = 2200 + B.r() * 2800; every(B, a, b, () => bird(B, Math.random() < 0.6 ? sp : 0)); };
  const crickets = (B, gain = 0.022) => { const f = 3800 + B.r() * 1200; every(B, 0.3, 0.8, () => { for (let k = 0; k < 3 + (Math.random() * 3 | 0); k++) tone(B, f, k * 0.045, 0.03, gain, 'triangle'); }); };
  const car = (B, gain = 0.3) => burst(B, 250 + Math.random() * 150, 1.1, 1.2 + Math.random() * 1.2, gain, 'pink', 1200 + Math.random() * 800);
  const horn = B => { const f = 380 + Math.random() * 120; tone(B, f, 0, 0.3, 0.05, 'square'); tone(B, f * 1.26, 0, 0.3, 0.04, 'square'); };
  const chime = (B, notes, step = 0.22, gain = 0.06, type = 'triangle') => notes.forEach((n, k) => tone(B, NOTE(n), 0.1 + k * step, 0.7, gain, type));
  const melody = (B, len) => { const sc = [0, 2, 4, 7, 9, 12], base = 64 + Math.floor(B.r() * 8); return Array.from({ length: len }, () => base + pick(B, sc)); };
  const dingdong = B => chime(B, melody(B, 2), 0.45, 0.05, 'sine');
  const clink = B => { const f = 2500 + Math.random() * 2500; tone(B, f, 0, 0.35, 0.03, 'sine'); tone(B, f * 1.5, 0.005, 0.25, 0.015, 'sine'); };
  const beat = (B, bpm, gain = 0.12) => { const p = 60 / bpm; every(B, p, p, () => tone(B, 70, 0, 0.18, gain, 'sine', 45)); };
  const pad = (B, gain = 0.022) => { const root = 55 + Math.floor(B.r() * 10), ch = pick(B, [[0, 4, 7], [0, 3, 7], [0, 5, 9], [0, 4, 9]]);
    const go = () => ch.forEach(n => tone(B, NOTE(root + n), 0, 2.6, gain, 'triangle')); go(); every(B, 2.4, 2.6, go); };
  const wind = (B, gain, f = 600) => { const w = bed(B, 'pink', f * (0.8 + B.r() * 0.5), 1.4, gain, 'bandpass'); lfo(B, w.fl.frequency, 0.05 + B.r() * 0.05, f * 0.5); lfo(B, w.g.gain, 0.04 + B.r() * 0.05, gain * 0.5); };
  const waves = (B, gain, rate = 0.12) => { const b = bed(B, 'pink', 700 + B.r() * 500, 0.6, gain); lfo(B, b.g.gain, rate * (0.8 + B.r() * 0.5), gain * 0.6); };
  const bell = (B, f, gain = 0.07) => [1, 2.76, 5.4].forEach((m, k) => tone(B, f * m, 0, 4.5 - k, gain / (k + 1)));
  const dog = B => { const f = 450 + Math.random() * 300, n = 1 + (Math.random() * 3 | 0); for (let k = 0; k < n; k++) later(B, k * 0.3, () => burst(B, f, 5, 0.12, 0.12, 'pink', f * 0.7, 0.15)); };   // 멀리 개 짖는 소리
  const kids = B => { for (let k = 0; k < 3; k++) tone(B, 700 + Math.random() * 500, k * 0.12, 0.15, 0.02, 'triangle', 900 + Math.random() * 600); };
  const scream = B => tone(B, 900 + Math.random() * 400, 0, 0.9, 0.03, 'sawtooth', 1500 + Math.random() * 500);

  /* ── 장소 종류별 소리 ── */
  const SCENES = {
    city(B, n) { bed(B, 'brown', 300 + B.r() * 200, 0.7, 0.45); every(B, 2, 5, () => car(B, 0.15)); if (n) crickets(B); else birds(B, 4, 9); },
    platform(B, n, line) {
      bed(B, 'brown', 160 + B.r() * 80, 0.8, 0.55); babble(B, 0.035);
      const arrive = () => { burst(B, 120, 0.8, 4, 0.5, 'brown', 500, 0.5); later(B, 2.2, () => { for (let k = 0; k < 6; k++) later(B, k * 0.16, () => burst(B, 700 + B.r() * 400, 2, 0.08, 0.2)); }); };
      // 호선마다 다른 도착 안내 멜로디
      const tunes = { 1: [64, 67, 72], 2: [72, 69, 72, 76], 3: [67, 71, 74], 4: [69, 72, 76, 72], 5: [62, 66, 69, 74], 6: [65, 69, 72], 7: [64, 68, 71, 76], 8: [70, 74, 77], 9: [71, 76, 79, 83] };
      chime(B, tunes[line] || melody(B, 3 + (B.r() * 2 | 0)));
      later(B, 1.2 + B.r(), arrive); every(B, 6, 9, arrive, 1);
    },
    gate(B) {
      bed(B, 'brown', 220, 0.8, 0.35); babble(B, 0.05); steps(B, 0.06, 0.3);
      const f = 1800 + B.r() * 900;
      every(B, 0.5, 1.3, () => { tone(B, f, 0, 0.09, 0.05, 'square'); if (Math.random() < 0.25) tone(B, f, 0.14, 0.09, 0.05, 'square'); });   // 삑 (카드 찍는 소리)
    },
    hall(B) {
      bed(B, 'brown', 250, 0.8, 0.35); babble(B, 0.07, 600); steps(B, 0.05);
      dingdong(B); every(B, 7, 11, () => dingdong(B), 1);                                                  // 안내 방송 딩동
    },
    exit(B, n) {
      bed(B, 'brown', 350, 0.7, 0.4); steps(B, 0.07, 0.35); every(B, 1, 2.6, () => car(B, 0.2));
      const esc = drone(B, 90 + B.r() * 30, 0.03, 'sawtooth'); lfo(B, esc.g.gain, 0.5, 0.01);              // 에스컬레이터
      if (n) crickets(B, 0.012);
    },
    station(B) { bed(B, 'brown', 200, 0.8, 0.45); babble(B, 0.05); dingdong(B); every(B, 5, 9, () => burst(B, 150, 0.8, 3, 0.3, 'brown', 400)); },
    busstop(B) {
      bed(B, 'brown', 380, 0.7, 0.4); every(B, 1.2, 2.6, () => car(B, 0.18));
      const bus = () => { const e = drone(B, 45 + Math.random() * 10, 0.0, 'sawtooth'); const t = ctx.currentTime;
        e.g.gain.linearRampToValueAtTime(0.05, t + 1); e.g.gain.linearRampToValueAtTime(0, t + 5); e.o.stop(t + 5.2);
        later(B, 2, () => burst(B, 3000, 1, 0.8, 0.12, 'white', 1500, 0.05));                              // 치익 (에어 브레이크)
        later(B, 2.8, () => { tone(B, 880, 0, 0.12, 0.04, 'square'); tone(B, 880, 0.2, 0.12, 0.04, 'square'); }); };   // 문 열림 삑삑
      later(B, 0.5, bus); every(B, 6, 10, bus, 1);
    },
    crosswalk(B, n) {
      bed(B, 'brown', 420, 0.7, 0.4); every(B, 0.8, 2, () => car(B, 0.22)); every(B, 8, 16, () => horn(B));
      const f = 1000 + B.r() * 600;
      const sig = () => { for (let k = 0; k < 10; k++) later(B, k * 0.5, () => tone(B, f, 0, 0.05, 0.05, 'square')); };   // 보행 신호 똑딱
      later(B, 1.5, sig); every(B, 9, 12, sig, 1);
      if (!n) steps(B, 0.05);
    },
    traffic(B, n) {
      const b = bed(B, 'brown', 550 + B.r() * 200, 0.7, 0.55); lfo(B, b.g.gain, 0.12, 0.2);
      every(B, 0.5 + B.r() * 0.5, 1.8, () => car(B, 0.3)); every(B, 6, 14, () => horn(B));
      if (n) every(B, 10, 18, () => tone(B, 700, 0, 2.2, 0.025, 'sawtooth', 500));                        // 멀리 사이렌
    },
    terminal(B) { bed(B, 'brown', 260, 0.8, 0.4); babble(B, 0.08); steps(B, 0.05); every(B, 3, 6, () => burst(B, 1500, 3, 0.4, 0.06, 'white', 900)); dingdong(B); every(B, 8, 12, () => dingdong(B), 1); },
    fishmarket(B) {
      babble(B, 0.11, 600); bed(B, 'pink', 1500, 0.6, 0.08, 'highpass');                                  // 물 흐르는 소리
      every(B, 0.5, 1.5, () => burst(B, 1200 + Math.random() * 1500, 2, 0.25, 0.12, 'white', 500));        // 첨벙
      every(B, 2, 4, () => tone(B, 300 + Math.random() * 150, 0, 0.5, 0.03, 'sawtooth', 220));             // 흥정 소리
    },
    market(B) { babble(B, 0.12); bed(B, 'brown', 300, 0.7, 0.22); every(B, 0.4, 1.4, () => burst(B, 2500 + Math.random() * 2000, 8, 0.05, 0.12)); every(B, 3, 6, () => tone(B, 260 + Math.random() * 120, 0, 0.6, 0.025, 'sawtooth', 200)); },
    foodalley(B, n) { babble(B, 0.1); every(B, 0.8, 2, () => clink(B)); every(B, 1, 3, () => burst(B, 4000, 1, 1.2, 0.05, 'white', 2500, 0.1)); if (n) beat(B, 96 + B.r() * 20, 0.06); },
    bridge(B, n) {
      waves(B, 0.3); wind(B, 0.15, 500);
      const train = () => { burst(B, 100, 0.7, 5, 0.45, 'brown', 300, 0.4); for (let k = 0; k < 14; k++) later(B, 0.6 + k * 0.26, () => burst(B, 500 + B.r() * 300, 2, 0.07, 0.15)); };
      later(B, 0.8, train); every(B, 8, 12, train, 1);
      if (n) crickets(B, 0.012);
    },
    fountain(B, n) { bed(B, 'white', 2500 + B.r() * 1500, 0.5, 0.18); bed(B, 'pink', 800, 0.7, 0.2); every(B, 0.2, 0.6, () => burst(B, 3000 + Math.random() * 3000, 3, 0.1, 0.05)); babble(B, 0.03); if (n) pad(B, 0.015); },
    river(B, n) { waves(B, 0.45, 0.1 + B.r() * 0.08); bed(B, 'white', 5000, 0.5, 0.02, 'highpass'); if (n) crickets(B); else birds(B, 2, 5); every(B, 4, 9, () => car(B, 0.06)); },
    amusement(B) {
      babble(B, 0.08); every(B, 2, 5, () => scream(B)); every(B, 1, 3, () => kids(B));
      const mel = melody(B, 8); let k = 0; every(B, 0.28, 0.28, () => { tone(B, NOTE(mel[k++ % 8]), 0, 0.25, 0.03, 'square'); }, 0);   // 회전목마 음악
    },
    stadium(B) {
      const c = bed(B, 'pink', 800, 0.6, 0.25, 'bandpass'); lfo(B, c.g.gain, 0.15, 0.15);
      every(B, 4, 8, () => burst(B, 700, 0.6, 3, 0.5, 'pink', 1200, 0.25));                               // 와아 함성
      every(B, 0.5, 0.5, () => tone(B, 90, 0, 0.15, 0.12, 'sine', 50));                                    // 응원 북
      every(B, 5, 9, () => { tone(B, 3000, 0, 0.5, 0.03, 'sine'); });
    },
    rink(B) { bed(B, 'brown', 200, 0.8, 0.3); every(B, 0.4, 1.2, () => burst(B, 5000, 2, 0.5, 0.06, 'white', 7000)); pad(B, 0.02); babble(B, 0.03); },
    sky(B, n) { wind(B, 0.35, 900); drone(B, 60 + B.r() * 20, 0.02); every(B, 3, 7, () => tone(B, NOTE(76 + Math.floor(B.r() * 8)), 0, 2, 0.015, 'sine')); if (n) pad(B, 0.012); },
    library(B) {
      bed(B, 'brown', 200, 0.7, 0.1); every(B, 1, 1, () => tone(B, 2200, 0, 0.02, 0.02, 'square'), 0);    // 시계 똑딱
      every(B, 2, 5, () => burst(B, 3500, 1.5, 0.35, 0.05, 'white', 1800, 0.2));                           // 책장 넘김
      every(B, 5, 10, () => burst(B, 300, 2, 0.3, 0.05, 'pink'));                                          // 기침·의자
    },
    mall(B) { babble(B, 0.06); bed(B, 'brown', 250, 0.7, 0.3); steps(B, 0.04); pad(B); every(B, 6, 12, () => dingdong(B)); },
    office(B) {
      drone(B, 110 + B.r() * 20, 0.012); bed(B, 'brown', 300, 0.7, 0.3);
      every(B, 0.07, 0.25, () => burst(B, 3500, 10, 0.03, 0.05));                                           // 키보드
      every(B, 8, 15, () => { const f = 1300 + B.r() * 400; for (let k = 0; k < 4; k++) tone(B, f, k * 0.12, 0.08, 0.03, 'sine'); });   // 전화벨
    },
    zoo(B) { birds(B, 0.6, 1.5); babble(B, 0.04); every(B, 3, 7, () => tone(B, 300 + Math.random() * 300, 0, 0.8, 0.04, 'sawtooth', 200)); every(B, 2, 4, () => kids(B)); },
    park(B, n) { wind(B, 0.18, 500); if (n) crickets(B); else { birds(B, 0.6 + B.r(), 2.5); every(B, 3, 6, () => kids(B)); } },
    mountain(B, n) { wind(B, 0.4, 700); if (n) crickets(B, 0.015); else birds(B, 1.5, 4); every(B, 6, 12, () => tone(B, 1200, 0, 0.6, 0.02, 'sine', 900)); },
    temple(B) { wind(B, 0.2, 500); bell(B, 150 + B.r() * 50); every(B, 7, 10, () => bell(B, 150 + B.r() * 50), 1); every(B, 1.2, 1.2, () => tone(B, 600, 0, 0.12, 0.03, 'triangle'), 0); birds(B, 3, 6); },   // 목탁
    palace(B, n) { wind(B, 0.25, 600); every(B, 0.6, 1.2, () => burst(B, 2000, 3, 0.08, 0.04, 'white', null, 0.1)); if (n) crickets(B); else birds(B, 2, 5); bell(B, 220 + B.r() * 60, 0.05); every(B, 9, 14, () => bell(B, 220 + B.r() * 60, 0.05), 1); },
    campus(B, n) { babble(B, n ? 0.02 : 0.05); bed(B, 'pink', 500, 0.6, 0.12); steps(B, 0.04, 0.6); if (n) crickets(B); else birds(B, 1.5, 4); },
    academy(B) { babble(B, 0.06); every(B, 1, 3, () => car(B, 0.15)); every(B, 10, 16, () => chime(B, [72, 67, 69, 64], 0.4, 0.04, 'sine')); },
    cafe(B) { babble(B, 0.05); pad(B, 0.02); every(B, 4, 9, () => burst(B, 4000, 1, 2, 0.06, 'white', 3000, 0.1)); every(B, 1, 3, () => clink(B)); },
    bar(B, n) { babble(B, 0.1); beat(B, 100 + B.r() * 30, n ? 0.12 : 0.07); every(B, 1, 3, () => clink(B)); every(B, 3, 6, () => tone(B, 400 + Math.random() * 200, 0, 0.4, 0.02, 'sawtooth', 600)); },
    shopstreet(B, n) { babble(B, 0.07); steps(B, 0.05); every(B, 5, 9, () => tone(B, NOTE(84), 0, 0.8, 0.03, 'sine')); if (n) beat(B, 110, 0.05); pad(B, 0.012); },   // 가게 문 종
    street(B, n) { babble(B, 0.07); bed(B, 'brown', 400, 0.7, 0.28); steps(B, 0.05); every(B, 2, 5, () => car(B, 0.15)); if (n) beat(B, 100 + B.r() * 30, 0.08); else birds(B, 4, 8); },
    home(B, n) { bed(B, 'brown', 280, 0.7, 0.2); every(B, 5, 10, () => dog(B)); if (n) crickets(B); else { birds(B, 2, 5); every(B, 4, 8, () => kids(B)); } },
    airport(B) { bed(B, 'brown', 300, 0.7, 0.35); babble(B, 0.05); steps(B, 0.04); every(B, 1.5, 3, () => burst(B, 600, 3, 1.2, 0.04, 'pink', 400)); dingdong(B); every(B, 7, 11, () => dingdong(B), 1); },   // 캐리어 바퀴
    runway(B) { wind(B, 0.25, 800); every(B, 4, 7, () => burst(B, 350, 0.9, 4, 0.4, 'pink', 2800, 0.6)); drone(B, 80, 0.02, 'sawtooth'); },
  };
  const EXTRAS = {
    rush: B => { steps(B, 0.07, 0.18); babble(B, 0.04); },
    sunset: B => every(B, 3, 6, () => tone(B, 1500 + Math.random() * 400, 0, 0.5, 0.025, 'triangle', 1000)),   // 갈매기·새 끼룩
    snow: B => steps(B, 0.06, 0.6),
    cat: B => every(B, 3, 6, () => tone(B, 700, 0, 0.7, 0.04, 'sawtooth', 450)),
    bloom: B => birds(B, 0.8, 2),
    bell: B => { bell(B, 330, 0.05); every(B, 8, 12, () => bell(B, 330, 0.05), 1); },
    bike: B => every(B, 3, 6, () => { tone(B, 2600, 0, 0.4, 0.03, 'sine'); tone(B, 2600, 0.15, 0.4, 0.03, 'sine'); }),
    closed: B => every(B, 4, 8, () => burst(B, 400, 4, 0.8, 0.08, 'white', 200)),    // 셔터 내려가는 소리
    phone: B => every(B, 5, 9, () => { for (let k = 0; k < 3; k++) tone(B, 425, k * 1.2, 0.8, 0.03, 'sine'); }),
    late: B => crickets(B, 0.01),
  };

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    return true;
  }
  function play(place, night) {
    if (!on || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    stop(0.15);
    const scene = sceneOf(place), out = ctx.createGain(), t = ctx.currentTime;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 0.35); out.connect(master);
    const B = { out, nodes: [], timers: [], dead: false, r: rngFor(place) };
    const file = ((window.CONFIG || {}).soundFiles || {})[scene];            // 직접 넣은 녹음 파일이 있으면 그것만
    if (file) { REC['_' + scene] = [file]; B.audio = recStart(B, '_' + scene, 0.9); }
    else {
      const [rk, rv, synth] = (PLACE_REC.find(([re]) => re.test(place)) || [])[1] || SCENE_REC[scene] || [null, 0, true];
      const nq = night ? (NIGHT_QUIET[scene] ?? 1) : 1;
      if (rk && rv * nq > 0) B.audio = recStart(B, rk, rv * nq * 0.9);
      if (synth || !B.audio) SCENES[scene](B, !!night, lineOf(place));
      extrasOf(place).forEach(k => EXTRAS[k](B));
    }
    cur = B;
  }
  function stop(fade = 0.4) {
    const B = cur; cur = null; if (!B || !ctx) return;
    B.dead = true; B.timers.forEach(clearTimeout);
    const t = ctx.currentTime; B.out.gain.cancelScheduledValues(t); B.out.gain.setValueAtTime(B.out.gain.value, t); B.out.gain.linearRampToValueAtTime(0, t + fade);
    if (B.audio) {                                                          // 녹음도 천천히 줄이고 멈춤
      const a = B.audio, v0 = a.volume; let k = 0;
      const iv = setInterval(() => { k++; a.volume = Math.max(0, v0 * (1 - k / 10)); if (k >= 10) { clearInterval(iv); a.pause(); a.removeAttribute('src'); a.load(); } }, fade * 100);
    }
    setTimeout(() => { B.nodes.forEach(n => { try { n.stop(); } catch (e) {} }); B.out.disconnect(); }, fade * 1000 + 100);
  }
  function setOn(v) {
    on = v;
    if (on && ensure() && ctx.state === 'suspended') ctx.resume();
    if (!on) stop();
    try { localStorage.setItem('soundOff', on ? '0' : '1'); } catch (e) {}
  }
  // 기본은 켜짐 (전에 꺼 두었으면 꺼진 채로). 브라우저가 막아 둔 소리는 페이지 첫 클릭·키 입력 때 풀림
  try { on = localStorage.getItem('soundOff') !== '1'; } catch (e) {}
  const unlock = () => { if (on && ensure() && ctx.state === 'suspended') ctx.resume(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlock, { passive: true }));
  const isOn = () => on;
  return { play, stop, setOn, isOn, sceneOf, extrasOf };
})();

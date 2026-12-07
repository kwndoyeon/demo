/* ============================================================
 *  모자이크 그래픽 (점 격자 지도)
 *   - 지역의 모양대로 격자를 깔고, 칸마다 그 위치의 인구밀도에 맞는 글리프를 그린다.
 *   - 인구가 많을수록 격자가 잘게 쪼개지고(칸 수↑), 적을수록 성기다.
 *   - 빈 칸 없이 7가지 글리프로 채워서, 밀도가 낮아도 허전해 보이지 않게 한다.
 * ============================================================ */
const Mosaic = (() => {
  const CELL_MAX = 22, CELL_MIN = 7;        // 칸 크기(px): 인구 적음 → 많음
  const PAD = 10;

  /* ---------- 글리프 스프라이트 (칸 크기·종류별로 한 번만 그려 캐시) ---------- */
  const spriteCache = new Map();
  // cls 0 빈 사각 / 1 회색 사각(빗금) / 2 링 / 3 링+점 / 4 짙은 링+회색 / 5 검은 점 / 6 검은 테두리 + 점(핫스팟)
  const NCLS = 7;
  let inkTone = 'ink';                      // 창 안 가는 선 그래픽 색 (검은 창이면 'inkLight')
  const setInk = (t, park) => { inkTone = t; if (park) V.park = park; };   // 검은 창: 선은 밝게, 녹지는 더 진하게
  /* 색 조합: base = 호버 창 · map = 전체 지도(조금 더 진하게) · accent = 호버한 지역(붉은색) */
  const TONES = {
    base:   { e: '#cfcfcf', eF: '#efefef', g: '#d6d6d6', gV: '#f1f1f1', hat: '#b8b8b8', r2: '#8e8e8e', d2: '#a2a2a2', r3: '#5f5f5f', d4: '#8a8a8a', r4: '#2f2f2f', d5: '#1d1d1d', k: '#111' },
    map:    { e: '#f0857a', eF: '#fbc9c3', g: '#f39b91', gV: '#fcd3ce', hat: '#ee7467', r2: '#ec5d50', d2: '#f07063', r3: '#e8402f', d4: '#f05a4c', r4: '#d42f22', d5: '#FD3D2E', k: '#a3190e' },   // 전체 지도: 빨강 계열
    hot:    { e: '#ea4b3d', eF: '#f59a91', g: '#ec5d50', gV: '#f7aba3', hat: '#e53e30', r2: '#e03022', d2: '#e64234', r3: '#d42416', d4: '#e33a2c', r4: '#bd190c', d5: '#f8301f', k: '#8a1006' },   // 밝은 화면 호버: 진한 빨강
    mapCool:{ e: '#ef8288', eF: '#fbc8cb', g: '#f2989d', gV: '#fcd2d4', hat: '#ec7077', r2: '#ea5860', d2: '#ee6c73', r3: '#e63a44', d4: '#ef545d', r4: '#d02731', d5: '#fa363f', k: '#a1161e' },   // 호버 중: 원래 레드에서 쿨톤 쪽으로 35%만
    blue:   { e: '#9ca4f0', eF: '#d3d7fa', g: '#acb3f3', gV: '#dde0fb', hat: '#8992ed', r2: '#717ce9', d2: '#7f89eb', r3: '#5a66e5', d4: '#6c77e8', r4: '#4854e0', d5: '#3f4ce1', k: '#3240c6' },   // 호버 중 주변: 파랑 (흰 바탕)
    dim:    { e: '#383838', eF: '#1c1c1c', g: '#2b2b2b', gV: '#191919', hat: '#3a3a3a', r2: '#444', d2: '#3e3e3e', r3: '#4e4e4e', d4: '#454545', r4: '#5a5a5a', d5: '#545454', k: '#626262' },   // 호버 중 주변: 회색 (처음보다 밝게, 직전보다 조금 어둡게)
    inkLight: { e: '#d4d4d4', eF: 'rgba(255,255,255,.2)', g: 'rgba(255,255,255,.34)', gV: 'rgba(255,255,255,.12)', hat: '#dedede', r2: '#f0f0f0', d2: '#f0f0f0', r3: '#f0f0f0', d4: '#bdbdbd', r4: '#f0f0f0', d5: '#f0f0f0', k: '#fafafa' },   // 검은 바탕 위 밝은 선
    inkBlack: { e: '#0a0a0a', eF: 'rgba(0,0,0,.12)', g: 'rgba(0,0,0,.22)', gV: 'rgba(0,0,0,.08)', hat: '#0a0a0a', r2: '#0a0a0a', d2: '#0a0a0a', r3: '#0a0a0a', d4: '#2a2a2a', r4: '#0a0a0a', d5: '#0a0a0a', k: '#0a0a0a' },   // 녹지(밝은 칸) 위 검정 선
    ink:    { e: '#3d3577', eF: 'rgba(37,29,92,.07)', g: 'rgba(37,29,92,.15)', gV: 'rgba(37,29,92,.05)', hat: '#2c2468', r2: '#251D5C', d2: '#251D5C', r3: '#251D5C', d4: '#5a5390', r4: '#251D5C', d5: '#251D5C', k: '#251D5C' },   // 흰 바탕 위 남색 선
    accent: { e: '#f0b9c6', eF: '#fbe1e7', g: '#f5c3cf', gV: '#fbe6eb', hat: '#ef9cb0', r2: '#ec7591', d2: '#f08ea5', r3: '#e44a6e', d4: '#ef7f99', r4: '#d61f4a', d5: '#e0244f', k: '#b8103a' },
  };
  function sprite(cls, variant, size, dpr, tone = 'base') {
    const key = `${cls}|${variant}|${size}|${dpr}|${tone}`;
    let c = spriteCache.get(key);
    if (c) return c;
    const T = TONES[tone] || TONES.base;
    c = document.createElement('canvas');
    c.width = c.height = Math.max(1, Math.round(size * dpr));
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const s = size, m = s / 2, r = s * 0.36;
    const INK_LW = tone === 'inkBlack' ? 3 : 2;               // 검은 창의 선 그래픽(네모·동그라미 테두리) 두께 — 녹지(회색) 칸 위 검정 3, 검은 바탕 위 흰색 2
    const inkLine = tone === 'inkLight' || tone === 'inkBlack';
    g.lineWidth = inkLine ? INK_LW : Math.max(1, s * 0.08);
    const ring = (col, rr = r) => { g.strokeStyle = col; g.beginPath(); g.arc(m, m, rr, 0, 6.2832); g.stroke(); };
    const dot = (col, rr) => { g.fillStyle = col; g.beginPath(); g.arc(m, m, rr, 0, 6.2832); g.fill(); };
    const inset = s < 7 ? 0.5 : 1;
    switch (cls) {
      case 0:
        if (variant && tone !== 'inkBlack' && tone !== 'inkLight') { g.fillStyle = T.eF; g.fillRect(inset, inset, s - 2 * inset, s - 2 * inset); }
        else if (tone === 'inkBlack' || tone === 'inkLight') {             // 검은 창의 빈 네모 (녹지 위 검정 · 검은 바탕 위 흰색): 동그라미 테두리와 같은 두께
          const lw = INK_LW, pad = s * 0.13;                                 // pad: 칸 가장자리에서 띄우는 거리 (클수록 네모 작게)
          g.strokeStyle = T.e; g.lineWidth = lw;
          g.strokeRect(pad + lw / 2, pad + lw / 2, s - 2 * pad - lw, s - 2 * pad - lw);
        }
        else { g.strokeStyle = T.e; g.lineWidth = 1; g.strokeRect(inset + 0.5, inset + 0.5, s - 2 * inset - 1, s - 2 * inset - 1); }
        break;
      case 1:
        if (inkLine) {                                           // 검은 창: 채운 회색 네모 대신 테두리 네모 (빈 네모와 같은 두께·크기), 빗금 칸은 그 안에 빗금만
          const pad = s * 0.13, lw = INK_LW;
          g.strokeStyle = T.e; g.lineWidth = lw;
          if (!variant) { g.strokeRect(pad + lw / 2, pad + lw / 2, s - 2 * pad - lw, s - 2 * pad - lw); break; }
          g.save(); g.beginPath(); g.rect(pad, pad, s - 2 * pad, s - 2 * pad); g.clip();
          g.strokeStyle = T.hat; g.lineWidth = 1;
          for (let k = -s; k < s * 2; k += Math.max(3, s * 0.2)) { g.beginPath(); g.moveTo(k, s); g.lineTo(k + s, 0); g.stroke(); }
          g.restore();
          break;
        }
        g.fillStyle = variant ? T.gV : T.g; g.fillRect(inset, inset, s - 2 * inset, s - 2 * inset);
        if (variant) {                                           // 빗금 칸
          g.save(); g.beginPath(); g.rect(inset, inset, s - 2 * inset, s - 2 * inset); g.clip();
          g.strokeStyle = T.hat; g.lineWidth = 1;
          for (let k = -s; k < s * 2; k += Math.max(3, s * 0.28)) { g.beginPath(); g.moveTo(k, s); g.lineTo(k + s, 0); g.stroke(); }
          g.restore();
        }
        break;
      case 2:
        ring(T.r2);
        if (variant) dot(T.d2, r * 0.4);
        break;
      case 3: ring(T.r3); dot(T.r3, r * 0.42); break;
      case 4: dot(T.d4, r); ring(T.r4); break;
      case 5: dot(T.d5, r * 1.02); break;
      default:
        g.strokeStyle = T.k; g.lineWidth = Math.max(1.2, s * 0.11); g.strokeRect(inset + 0.5, inset + 0.5, s - 2 * inset - 1, s - 2 * inset - 1);
        dot(T.k, r * 0.62);
    }
    spriteCache.set(key, c);
    return c;
  }

  /* ---------- 호버 창 전용 팔레트 (레퍼런스 회화: 회색 캔버스 + 검은 펜 선 + 네온 덩어리 + 라일락 테두리) ----------
   *  0~2 단계  : 기존 글리프를 검은 잉크로 (빈 사각 · 빗금 · 링 …)
   *  3~4 단계  : 네온 오렌지 큰 원
   *  5~6 단계  : 칸을 꽉 채운 네온 레드 / 핑크 → 이웃끼리 한 덩어리
   *  녹지      : 칸을 꽉 채운 네온 연두
   *  덩어리 가장자리에는 라일락 선 */
  const V = { bg: '#ffffff', blue: '#1398FF', green: '#3EFFA5', violet: '#7B6CF6', pink: '#FF3ED8', red: '#FD3D2E', park: 'rgba(62,255,165,.22)', ink: '#251D5C' };
  /* 호버 창 9단계 (낮음 → 높음): 0·1·2 잉크 글리프 / 3 핑크 줄무늬 / 4 연두 원(포인트, 가장 많음) / 5 바이올렛 링 / 6 빨강 사각 테두리 / 7 파랑 칸 / 8 핑크 칸 */
  const NBIN = 8;
  /* 단계별 모양 (동그라미만 반복되지 않게)
   *  3 핑크: 가로 줄무늬 · 4 연두: 원 · 5 바이올렛: 두꺼운 링 · 6 파랑 칸 · 7 핑크 칸 */
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawBin(ctx, b, px, py, cell, variant, dpr, rnd = 0) {
    if (b <= 2) { ctx.drawImage(sprite(b, variant, cell, dpr, inkTone), px, py, cell, cell); return; }
    if (b >= 6) { ctx.fillStyle = b === 7 ? V.pink : V.blue; ctx.fillRect(px, py, cell + 0.5, cell + 0.5); return; }   // 6 파랑 칸 · 7 핑크 칸
    const cx = px + cell / 2, cy = py + cell / 2;
    if (b === 3) {                                                   // 핑크 가로 줄무늬
      ctx.fillStyle = V.pink;
      const n = 3, bh = Math.max(2, cell * 0.2), gap = (cell * 0.9 - n * bh) / (n - 1);   // 굵은 줄
      for (let k = 0; k < n; k++) ctx.fillRect(px + cell * 0.05, py + cell * 0.05 + k * (bh + gap), cell * 0.9, bh);
      return;
    }
    if (b === 4) {                                                   // 연두 (포인트): 세 가지 모양 섞임
      ctx.fillStyle = V.green;
      ctx.beginPath(); ctx.arc(cx, cy, cell * 0.5, 0, 6.2832); ctx.fill();                              // 정원 (칸에 꽉)
      return;
    }
    ctx.strokeStyle = V.violet; ctx.lineWidth = cell * 0.26;        // 바이올렛 두꺼운 링
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.37, 0, 6.2832); ctx.stroke();
  }

  const MIX = [1, 1, 1, 0, 0, 0, 0];   // 높은 단계는 섞지 않고 단색으로만 (단순하게)   // 단계별로 기존(잉크) 글리프를 쓸 비율
  function spriteVivid(cls, variant, size, dpr) {
    const key = `V2${cls}|${variant}|${size}|${dpr}`;
    let c = spriteCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = Math.max(1, Math.round(size * dpr));
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const s = size, m = s / 2;
    const dot = (col, rr) => { g.fillStyle = col; g.beginPath(); g.arc(m, m, rr, 0, 6.2832); g.fill(); };
    switch (cls) {
      case 'G': g.fillStyle = V.green; g.fillRect(0, 0, s, s); break;
      case 6: g.fillStyle = V.pink; g.fillRect(0, 0, s, s); break;
      case 5: g.fillStyle = V.red; g.fillRect(0, 0, s, s); break;
      case 4: dot(V.orangeR, s * 0.47); break;
      case 3: dot(V.orange, s * 0.36); break;
      default: return sprite(cls, variant, size, dpr, inkTone);
    }
    spriteCache.set(key, c);
    return c;
  }
  const FILL = new Set([5, 6, 7]);   // 칸을 꽉 채우는 단계(7 = 녹지)

  /* ---------- 해시 · 값 노이즈 (칸마다 자연스러운 편차) ---------- */
  function hash2(i, j, seed) {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  /* ---------- 점-다각형 판정 ---------- */
  function inRing(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const inPoly = (x, y, rings) => inRing(x, y, rings[0]) && !rings.slice(1).some(h => inRing(x, y, h));

  /**
   * 지역 준비: 지역에 속한 행정동들을 캔버스 크기에 맞춰 투영하고 격자 캐시를 만든다.
   * dongs: [{idx, geometry}]
   */
  function prepare(dongs, W, H, pad = PAD) {
    const fc = { type: 'FeatureCollection', features: dongs.map(d => ({ type: 'Feature', geometry: d.geometry, properties: {} })) };
    const proj = d3.geoMercator().fitExtent([[pad, pad], [W - pad, H - pad]], fc);
    const items = dongs.map(d => {
      const polys = (d.geometry.type === 'Polygon' ? [d.geometry.coordinates] : d.geometry.coordinates)
        .map(poly => poly.map(ring => ring.map(p => proj(p))));
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      polys.forEach(poly => poly[0].forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }));
      return { idx: d.idx, polys, bbox: [x0, y0, x1, y1] };
    });
    return { W, H, items, proj, grids: new Map() };
  }

  function locate(prep, x, y) {
    for (const it of prep.items) {
      const b = it.bbox;
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      for (const poly of it.polys) if (inPoly(x, y, poly)) return it.idx;
    }
    return -1;
  }

  function grid(prep, cell) {
    let g = prep.grids.get(cell);
    if (g) return g;
    const cols = Math.floor(prep.W / cell), rows = Math.floor(prep.H / cell);
    const x0 = (prep.W - cols * cell) / 2, y0 = (prep.H - rows * cell) / 2;
    const ids = new Int16Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) ids[j * cols + i] = locate(prep, x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell);
    g = { cols, rows, x0, y0, ids };
    prep.grids.set(cell, g);
    return g;
  }

  /** 밀도 + 위치 노이즈 → 글리프 단계(0~6). 칸 크기가 바뀌어도 같은 자리는 비슷한 값 */
  /* 칸 값 = 밀도 × 위치 노이즈 */
  function value(dens, px, py, seed) {
    const n = 0.72 * vnoise(px / 64, py / 64, seed) + 0.28 * hash2(Math.floor(px / 4), Math.floor(py / 4), seed + 7);
    return dens * (0.35 + 1.3 * n);
  }
  function classify(dens, px, py, th, seed) {
    const v = value(dens, px, py, seed);
    let cls = 0;
    while (cls < NCLS - 1 && v >= th[cls]) cls++;
    return cls;
  }

  const cellFor = (u, [cmax, cmin]) => Math.round(cmax - (cmax - cmin) * Math.min(1, Math.max(0, u)));
  /** 호버 창 범례용 */
  function legendBin(b, size = 15) {
    const c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    c.width = c.height = size * dpr; c.style.width = c.style.height = size + 'px';
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    if (b === 'park') { g.fillStyle = V.park; g.fillRect(0, 0, size, size); }
    else drawBin(g, b, 0, 0, size, b === 1 ? 1 : 0, dpr);
    return c;
  }

  /** 인구 규모 u(0~1) → 칸 크기. 인구가 많을수록 작은 칸(= 더 촘촘한 격자) */
  const cellSizeFor = u => Math.round(CELL_MAX - (CELL_MAX - CELL_MIN) * Math.min(1, Math.max(0, u)));

  /**
   * 그리기
   *  opt.u          0~1 지역의 상대 인구 규모
   *  opt.density    (dongIdx) => 명/km²
   *  opt.thresholds 길이 6 (오름차순) → 글리프 7단계 경계
   *  opt.seed       지역별 고정 노이즈 시드
   */
  function render(canvas, prep, opt) {
    const dpr = window.devicePixelRatio || 1;
    const W = prep.W, H = prep.H;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (opt.bg) { ctx.fillStyle = opt.bg; ctx.fillRect(0, 0, W, H); }   // 기본은 투명 (뒤가 비치게)

    const vivid = opt.style === 'vivid';
    const [cmax, cmin] = opt.cellRange || [CELL_MAX, CELL_MIN];
    const cell = cellFor(opt.u, [cmax, cmin]);
    const g = grid(prep, cell);
    const th = opt.thresholds;
    const densCache = new Map();
    const parkEdges = [];
    let drawn = 0, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;   // 실제로 그린 칸들의 범위
    for (let j = 0; j < g.rows; j++) {
      for (let i = 0; i < g.cols; i++) {
        const id = g.ids[j * g.cols + i];
        if (id < 0) continue;
        let dens = densCache.get(id);
        if (dens === undefined) { dens = opt.density(id); densCache.set(id, dens); }
        const px = g.x0 + i * cell, py = g.y0 + j * cell;
        const variant = hash2(i, j, opt.seed + 3) < 0.45 ? 1 : 0;
        if (vivid) {
          const M = opt.margin || 0;                                         // 최소 여백 밖으로 나가는 칸은 그리지 않음
          if (px < M || py < M || px + cell > W - M || py + cell > H - M) continue;
          const isPark = opt.green && opt.green(px + cell / 2, py + cell / 2);
          if (isPark) {                                                      // 실제 녹지: 옅은 바탕만
            if (inkTone === 'inkLight') {                                    // 검은 창: 칸마다 흰 테두리 (붙은 칸 사이 흰 선이 또렷하게)
              ctx.fillStyle = V.park; ctx.fillRect(px, py, cell, cell);
              parkEdges.push([px, py]);                                      // 흰 테두리는 맨 마지막에 (옆 칸 그래픽에 덮이지 않게)
            } else { ctx.fillStyle = V.park; ctx.fillRect(px, py, cell + 0.5, cell + 0.5); }
          }
          const v = value(dens, px, py, opt.seed), bins = opt.bins;
          let b = 0; while (b < NBIN - 1 && v >= bins[b]) b++;
          if (b === 0 && hash2(i, j, opt.seed + 5) < 0.35) continue;        // 가장 낮은 칸은 일부 비워 숨통
          const keepInk = inkTone;
          if (isPark && inkTone === 'inkLight') inkTone = 'inkBlack';        // 검은 창의 녹지 칸: 흰 선 그래픽 → 검정 선
          if (isPark && keepInk === 'inkLight') {                           // 녹지 칸: 그래픽을 흰 테두리 안쪽에 (안 튀어나오게)
            const e = Math.max(0.75, cell * 0.025) * 2;
            drawBin(ctx, b, px + e, py + e, cell - 2 * e, variant, dpr, hash2(i, j, opt.seed + 17));
          } else drawBin(ctx, b, px, py, cell, variant, dpr, hash2(i, j, opt.seed + 17));
          inkTone = keepInk;
          if (px < bx0) bx0 = px; if (py < by0) by0 = py; if (px + cell > bx1) bx1 = px + cell; if (py + cell > by1) by1 = py + cell;
          drawn++; continue;
        }
        const cls = classify(dens, px, py, th, opt.seed);
        ctx.drawImage(sprite(cls, variant, cell, dpr, opt.tone || 'base'), px, py, cell, cell);
        drawn++;
      }
    }
    if (parkEdges.length) {                                                 // 녹지 칸 흰 테두리: 모든 칸을 다 그린 뒤 한 번에 → 어디서나 같은 두께
      //  선을 칸 경계선 위에 그림 → 붙은 두 칸의 선이 정확히 같은 자리에 겹쳐서, 붙은 곳도 바깥 테두리와 같은 두께
      const lw = Math.max(1.25, cell * 0.045);
      ctx.strokeStyle = '#e6e6e6'; ctx.lineWidth = lw;   // 녹지 칸 테두리 색
      ctx.beginPath();
      parkEdges.forEach(([x, y]) => ctx.rect(x, y, cell, cell));
      ctx.stroke();
    }
    return { cell, cols: g.cols, rows: g.rows, drawn, bbox: [bx0, by0, bx1, by1] };
  }

  /** 범례용: 글리프 7개를 작은 캔버스로 */
  function legendGlyph(cls, size = 16, style) {
    const c = document.createElement('canvas');
    const dpr = window.devicePixelRatio || 1;
    const two = false;
    const w = two ? size * 2 + 2 : size;
    c.width = w * dpr; c.height = size * dpr; c.style.width = w + 'px'; c.style.height = size + 'px';
    const g = c.getContext('2d');
    if (style !== 'vivid') g.drawImage(sprite(cls, 0, size, dpr, 'map'), 0, 0);
    else g.drawImage(spriteVivid(cls, cls === 1 ? 1 : 0, size, dpr), 0, 0);
    return c;
  }

  return { setInk, VIVID: V, NBIN, value, cellFor, gridFor: (prep, cell) => grid(prep, cell), legendBin, prepare, render, cellSizeFor, legendGlyph, sprite, classify, hash2, NCLS, CELL_MAX, CELL_MIN };
})();

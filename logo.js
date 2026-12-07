/* ============================================================
 *  SEOUL O’CLOCK 로고 (캔버스) — 메인·상세 페이지 공용
 *   - SEOUL 은 왼쪽을 따라 위→아래로 내려오다가, 왼쪽 아래 모서리에서 1/4 원을 그리며 돌아
 *     CLOCK 으로 이어져 아래쪽을 따라 오른쪽으로 감 (글자를 길 위에 한 자씩 놓음)
 *   - 가운데 빈 곳에 큰 O(원) + ’
 *     SeoulLogo.draw(canvas, color)                    → O 는 그냥 원
 *     SeoulLogo.draw(canvas, color, { clock: 13.5 })   → O 안에 24시간 바늘 (위 = 00시, 한 바퀴 = 하루)
 *   돌려주는 값: 원의 위치 {cx, cy, r} (시계 돌리기 판정용)
 * ============================================================ */
const SeoulLogo = (() => {
  const LOGO_F = "Pretendard, 'Apple SD Gothic Neo', system-ui, sans-serif";
  const LOGO_AP = "'KoPubWorld Dotum', 'KoPubWorldDotum', Pretendard, sans-serif";   // ’ 만 KoPubWorld 돋움

  /* ── 모양 조절 ── */
  const TRACK = 0.02;    // 글자 사이 간격 (글자 크기 배수)
  const WORD_GAP = 0.38; // SEOUL 과 CLOCK 사이 간격 (글자 크기 배수)
  const SEOUL_SP = [-0.04, -0.03, 0.085, 0.115];   // SEOUL 글자 사이 간격 (S-E, E-O, O-U, U-L). + 넓게, - 좁게
  const CLOCK_SP = [0.10, -0.01, -0.06, -0.06]; // CLOCK 글자 사이 간격 (C-L, L-O, O-C, C-K). + 넓게, - 좁게
  const CLOCK_DROP = [0, 0, 0.025, 0.025, 0.012]; // CLOCK 각 글자를 아래로 내리는 정도 (글자 크기 배수) — OCK 가 L 보다 떠 보여서
  const REST = 0.5;     // 가운데 원 ~ OUL·CLO 거리 하한 (SE·CK 거리 대비)
  const O_SIZE = 0.88;   // 가운데 원 크기 (글자 안쪽 칸 대비, 1 = 꽉)
  const GAP = 0.24;      // 글자와 가운데 O 사이 여백 (글자 크기 배수)
  const AP_K = 0.95;    // ’ 크기 (원 지름 배수)
  const AP_GAP = 0.04;  // 원과 ’ 사이 최소 간격 (원 지름 배수)
  const RING = 0.085;     // 원 굵기 (원 지름 대비)
  const HAND = 0.035;     // 바늘 굵기 (원 지름 대비)

  function draw(cv, color = '#fff', opt = {}) {
    if (!cv) return null;
    const W = cv.parentElement.clientWidth, H = cv.parentElement.clientHeight, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.fillStyle = color; g.strokeStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'left';

    // 100px 기준 글자 폭 · 대문자 높이
    g.font = `500 100px ${LOGO_F}`;
    const capA = g.measureText('H').actualBoundingBoxAscent / 100;
    const wOf = t => [...t].map(ch => g.measureText(ch).width / 100);
    const wS = wOf('SEOUL'), wC = wOf('CLOCK');
    const sum = a => a.reduce((x, y) => x + y, 0);
    const len1 = sum(wS) + sum(wC) + sum(SEOUL_SP) + sum(CLOCK_SP) + WORD_GAP;   // 글자 크기 1 일 때 전체 길이

    // 길: 왼쪽 세로줄(x = bx) → 1/4 원(반지름 R) → 아래 가로줄(y = by). 글자 기준선이 이 길 위, 글자 윗부분은 안쪽
    //  모서리 1/4 원의 중심 = 가운데 O 의 중심 → 글자가 O 를 감싸며 돌아감. O 위쪽은 로고 맨 위에 닿게
    //  SEOUL 이 맨 위에서 시작하고 CLOCK 이 맨 오른쪽에서 끝나도록 글자 크기 F 를 맞춤
    let F = H * 0.2, bx, by, R, L1, L2, L3;
    for (let it = 0; it < 12; it++) {
      bx = 0.01 * F; by = H - (0.015 + Math.max(...CLOCK_DROP)) * F;
      R = (by + (capA + GAP) * F) / 2;
      L1 = by - R; L2 = Math.PI / 2 * R; L3 = W - (bx + R);
      F = (L1 + L2 + L3) / len1;
    }
    const at = s => {                   // 길 위 거리 s → [x, y, 진행 방향 각도]
      if (s <= L1) return [bx, s, Math.PI / 2];
      if (s <= L1 + L2) {
        const a = (s - L1) / R;          // 0 → π/2
        return [bx + R - R * Math.cos(a), L1 + R * Math.sin(a), Math.PI / 2 - a];
      }
      return [bx + R + (s - L1 - L2), by, 0];
    };
    g.font = `500 ${F}px ${LOGO_F}`;
    let s = 0;
    const pts = [];
    const put = (word, ws, sp, drop, grpOf) => [...word].forEach((ch, i) => {
      const grp = grpOf(i);
      const w = ws[i] * F, [x, y, ang] = at(s + w / 2);
      const dy = (drop ? drop[i] : 0) * F;
      g.save(); g.translate(x, y); g.rotate(ang); g.fillText(ch, -w / 2, dy); g.restore();
      // 글자 자리(대문자 상자)의 점들 — 가운데 원과 글자 사이 거리 재는 용
      const co = Math.cos(ang), si = Math.sin(ang);
      for (let u = 0; u <= 6; u++) for (let v = 0; v <= 3; v++) {
        const lx = -w * 0.42 + w * 0.84 * u / 6, ly = dy - capA * F * v / 3;
        pts.push([x + lx * co - ly * si, y + lx * si + ly * co, grp]);
      }
      s += w + (i < ws.length - 1 ? (sp ? sp[i] : TRACK) : 0) * F;
    });
    put('SEOUL', wS, SEOUL_SP, null, i => i < 2 ? i : 4);          // 0 = S, 1 = E
    s += WORD_GAP * F;
    put('CLOCK', wC, CLOCK_SP, CLOCK_DROP, i => i >= 3 ? i - 1 : 4);   // 2 = C, 3 = K, 4 = 나머지

    // 가운데: 큰 O(원) — 모서리 원과 같은 중심, 글자 안쪽에서 GAP 만큼 띄움. ’ 는 오른쪽 위
    const D = 2 * (R - (capA + GAP) * F) * O_SIZE;
    //  ’ : 오른쪽 끝 = K 오른쪽 끝, 윗부분 = S 윗부분
    g.font = `500 100px ${LOGO_F}`;
    const sTop = -g.measureText('S').actualBoundingBoxLeft / 100 * F;          // S 잉크 윗부분 y
    g.font = `500 ${D * AP_K}px ${LOGO_AP}`;
    const ap = g.measureText('’'), apW = ap.actualBoundingBoxLeft + ap.actualBoundingBoxRight, apH = ap.actualBoundingBoxAscent + ap.actualBoundingBoxDescent;
    const apX = W - apW;
    g.fillText('’', apX + ap.actualBoundingBoxLeft, sTop + ap.actualBoundingBoxAscent);
    for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4; v++) pts.push([apX + apW * u / 4, sTop + apH * v / 4, 4]);
    //  원 위치: SE 와의 거리 = CK 와의 거리가 되도록, 그리고 그 거리가 최대한 크게.
    //  나머지 글자(OUL · CLO · ’)는 그 거리의 REST 배 이상 떨어지게. 원 윗부분은 S 윗부분보다 위로 안 감
    const dists = (x, y) => {
      const m = [Infinity, Infinity, Infinity, Infinity, Infinity];
      for (const [px, py, k] of pts) m[k] = Math.min(m[k], Math.hypot(px - x, py - y));
      return m.map(v => v - D / 2);
    };
    const clear = (x, y) => {   // SE 평균 거리, CK 평균 거리 중 작은 쪽 (둘이 같을수록 큼), 나머지 글자는 REST 배 이상
      const m = dists(x, y);
      return Math.min((m[0] + m[1]) / 2, (m[2] + m[3]) / 2, m[4] / REST);
    };
    let cx = bx + R, cy = by - R, best = -Infinity;
    for (let x = D / 2; x <= W - D / 2; x += 1) for (let y = sTop + D / 2; y <= H - D / 2; y += 1) {
      const c = clear(x, y); if (c > best) { best = c; cx = x; cy = y; }
    }
    const sw = D * RING, r = D / 2 - sw / 2;
    g.lineWidth = sw;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();

    // 시계 바늘: 가운데에서 바깥으로 한 줄, 끝은 각지게 (위 = 00시, 시계 방향으로 24시간에 한 바퀴)
    if (opt.clock != null) {
      const t = ((opt.clock % 24) + 24) % 24, ang = t / 24 * Math.PI * 2 - Math.PI / 2;
      const len = r - sw / 2 - D * 0.06;
      g.lineWidth = D * HAND; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len); g.stroke();
    }
    return { cx, cy, r: D / 2 };
  }
  return { draw };
})();

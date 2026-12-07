/* ============================================================
 *  서울 250m 격자 (국가지점번호 · EPSG:5179)
 *   - 격자 ID 예: '다사55005250'
 *       첫 글자 = 동서 100km 칸 (가=700km, 나=800km, 다=900km …)
 *       둘째 글자 = 남북 100km 칸 (가=1300km … 사=1900km)
 *       숫자 4+4 = 그 칸 안에서 동쪽·북쪽 거리 (10m 단위) → 격자의 왼쪽 아래 모서리
 *   - EPSG:5179 (GRS80 · 횡메르카토르, 중앙경선 127.5°, 원점위도 38°, k=0.9996, 1,000,000 / 2,000,000)
 *     → 경위도로 바꿔 지도(d3 투영) 위에 정확히 얹음
 * ============================================================ */
const Grid = (() => {
  const LET = ['가', '나', '다', '라', '마', '바', '사', '아', '자', '차', '카', '타', '파', '하'];
  const X0 = 7, Y0 = 13, SIZE = 250;          // 100km 단위 시작값 · 격자 크기(m)

  /** 격자 ID → [x, y] (EPSG:5179, 왼쪽 아래 모서리). 형식이 다르면 null */
  function parseId(id) {
    const m = /^([가-힣])([가-힣])(\d{4})(\d{4})$/.exec(String(id).trim());
    if (!m) return null;
    const ix = LET.indexOf(m[1]), iy = LET.indexOf(m[2]);
    if (ix < 0 || iy < 0) return null;
    return [(X0 + ix) * 100000 + (+m[3]) * 10, (Y0 + iy) * 100000 + (+m[4]) * 10];
  }
  /** [x, y] (EPSG:5179) → 격자 ID (데모용) */
  function makeId(x, y) {
    const ix = Math.floor(x / 100000) - X0, iy = Math.floor(y / 100000) - Y0;
    const p4 = v => String(Math.round((v % 100000) / 10)).padStart(4, '0');
    return LET[ix] + LET[iy] + p4(x) + p4(y);
  }

  /* ---- EPSG:5179 ↔ 경위도 (횡메르카토르, Snyder 식) ---- */
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const k0 = 0.9996, lat0 = 38 * Math.PI / 180, lon0 = 127.5 * Math.PI / 180, FE = 1000000, FN = 2000000;
  const A0 = 1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256;
  const mer = p => a * (A0 * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const M0 = mer(lat0), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

  /** [x, y] (EPSG:5179) → [경도, 위도] */
  function toLonLat(x, y) {
    const M = M0 + (y - FN) / k0, mu = M / (a * A0);
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1);
    const C1 = ep2 * c * c, T1 = t * t, N1 = a / Math.sqrt(1 - e2 * s * s), R1 = a * (1 - e2) / (1 - e2 * s * s) ** 1.5;
    const D = (x - FE) / (N1 * k0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return [lon * 180 / Math.PI, lat * 180 / Math.PI];
  }

  /** [경도, 위도] → [x, y] (EPSG:5179) */
  function fromLonLat(lonDeg, latDeg) {
    const p = latDeg * Math.PI / 180, l = lonDeg * Math.PI / 180;
    const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
    const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = (l - lon0) * c;
    const x = FE + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
    const y = FN + k0 * (mer(p) - M0 + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
    return [x, y];
  }

  /** 격자 ID 목록 → 각 격자의 네 모서리·가운데 (경위도) */
  function cells(ids) {
    return ids.map(id => {
      const p = parseId(id);
      if (!p) return null;
      const [x, y] = p;
      return {
        id,
        corners: [toLonLat(x, y), toLonLat(x + SIZE, y), toLonLat(x + SIZE, y + SIZE), toLonLat(x, y + SIZE)],
        center: toLonLat(x + SIZE / 2, y + SIZE / 2),
      };
    });
  }

  return { parseId, makeId, toLonLat, fromLonLat, cells, SIZE, AREA_KM2: (SIZE / 1000) ** 2 };
})();

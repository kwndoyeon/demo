/* ============================================================
 *  행정동별 생활인구(실제 데이터) → data/population.json 만들기
 *    node scripts/fetch-population.js                 (config.js 의 apiKey 사용)
 *    SEOUL_KEY=인증키 node scripts/fetch-population.js  (GitHub Actions 에서는 이렇게)
 *    SEOUL_DATE=20261201 node scripts/fetch-population.js  (날짜를 직접 지정할 때)
 *
 *  - 서비스: Spop250mLocalResdDong ([내국인] 행정동별 서울 생활인구)
 *  - 오늘부터 거꾸로 가며 하루치(행정동 ~427개 × 24시간)가 다 들어온 가장 최근 날을 찾아 받음
 *  - 결과: data/population.json = { date, service, codes:[행정동코드…], vals:[[0~23시 24개]…] }
 *  - 이 파일이 있으면 사이트(GitHub Pages 포함)는 API 를 부르지 않고 이 파일로 실제 인구를 그림
 *  - Node 18 이상 필요 (fetch 내장)
 * ============================================================ */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const cfgText = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
const KEY = process.env.SEOUL_KEY || (cfgText.match(/apiKey:\s*'([^']+)'/) || [])[1];
const SERVICE = process.env.SEOUL_SERVICE || 'Spop250mLocalResdDong';
const BASE = process.env.SEOUL_API || 'http://openapi.seoul.go.kr:8088';
const OUT = path.join(ROOT, 'data', 'population.json');
const MIN_ROWS = 24 * 350;          // 하루치가 다 들어온 날만 (행정동 ~427개 × 24시간)
if (!KEY) { console.error('API 키가 없습니다 (SEOUL_KEY 환경변수 또는 config.js apiKey)'); process.exit(1); }

const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());

async function page(date, s, e) {
  for (let t = 0; ; t++) {
    try {
      const res = await fetch(`${BASE}/${KEY}/json/${SERVICE}/${s}/${e}/${date}`);
      const j = await res.json();
      const root = j[SERVICE];
      const result = (root && root.RESULT) || j.RESULT || {};
      if (result.CODE === 'INFO-200') return { rows: [], total: 0 };                 // 그날 자료 없음
      if (!root) throw new Error(`${result.CODE || 'ERROR'} ${result.MESSAGE || '응답 형식이 다름'}`);
      return { rows: root.row || [], total: Number(root.list_total_count) || 0 };
    } catch (err) {
      if (/INFO-100|INFO-300|ERROR-/.test(err.message)) throw err;                  // 인증키 문제 등은 다시 해도 똑같음
      if (t >= 3) throw err;
      await new Promise(r => setTimeout(r, 1500 * (t + 1)));
    }
  }
}

(async () => {
  // ① 날짜 찾기
  let date = process.env.SEOUL_DATE, total = 0;
  if (!date) {
    const d = new Date(); d.setDate(d.getDate() - 2);
    for (let i = 0; i < 60 && !date; i++, d.setDate(d.getDate() - 1)) {
      const n = (await page(ymd(d), 1, 1)).total;
      process.stdout.write(`  ${ymd(d)}: ${n}줄\n`);
      if (n >= MIN_ROWS) { date = ymd(d); total = n; }
    }
    if (!date) throw new Error('최근 60일 안에 하루치가 다 있는 날을 찾지 못했습니다');
  }
  // ② 하루치 전부 받기 (1,000줄씩)
  const first = await page(date, 1, 1000);
  total = first.total;
  console.log(`날짜 ${date} · 총 ${total.toLocaleString()}줄 받는 중…`);
  const rows = first.rows.slice(), starts = [];
  for (let s = 1001; s <= total; s += 1000) starts.push(s);
  let k = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (k < starts.length) { const s = starts[k++]; rows.push(...(await page(date, s, Math.min(s + 999, total))).rows); }
  }));
  // ③ 행정동코드 → 0~23시
  const map = new Map();
  for (const r of rows) {
    const code = String(r.H_DNG_CD || r.ADSTRD_CODE_SE || '').trim(), h = parseInt(r.TT, 10);
    if (!code || !(h >= 0 && h < 24)) continue;
    if (!map.has(code)) map.set(code, new Array(24).fill(0));
    const v = Number(String(r.SPOP ?? r.TOT_LVPOP_CO ?? '').trim());
    map.get(code)[h] = Number.isFinite(v) ? Math.round(v) : 0;                       // '*'(3명 이하) → 0
  }
  if (map.size < 300) throw new Error(`행정동이 ${map.size}개뿐입니다 — 응답을 확인하세요`);
  const codes = [...map.keys()].sort();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ date, service: SERVICE, updated: new Date().toISOString(), codes, vals: codes.map(c => map.get(c)) }));
  console.log(`완료 → data/population.json (${date}, 행정동 ${codes.length}개, ${(fs.statSync(OUT).size / 1e3).toFixed(0)}KB)`);
})().catch(e => { console.error('실패:', e.message); process.exit(1); });

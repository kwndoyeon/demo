/* ============================================================
 *  250m 격자 생활인구 → data/grid.json 만들기
 *    node scripts/fetch-grid.js            (config.js 의 apiKey 사용)
 *    SEOUL_KEY=인증키 node scripts/fetch-grid.js
 *
 *  - 서비스: Se250MSpopLocalResd ([내국인] 서울 생활인구(250m))
 *  - API 는 '4일 전' 하루치만 줌. 하루 = 약 8,500 격자 × 24시간 ≈ 20만 줄 → 1,000줄씩 나눠 받음 (1~2분)
 *  - 결과: data/grid.json = { ymd, ids:[격자ID…], pop:[격자마다 0~23시 24개] }  (3명 이하 '*' → 0)
 *  - 이 파일을 GitHub 에 같이 올리면 GitHub Pages 에서도 실제 격자 데이터로 뜸
 * ============================================================ */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const cfgText = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
const KEY = process.env.SEOUL_KEY || (cfgText.match(/apiKey:\s*'([^']+)'/) || [])[1];
const SERVICE = process.env.SEOUL_GRID_SERVICE || 'Se250MSpopLocalResd';
const BASE = process.env.SEOUL_API || 'http://openapi.seoul.go.kr:8088';
const OUT = path.join(ROOT, 'data', 'grid.json');
if (!KEY) { console.error('API 키가 없습니다 (config.js apiKey 또는 SEOUL_KEY)'); process.exit(1); }

const getJson = url => new Promise((ok, fail) => {
  const r = http.get(url, { timeout: 30000 }, res => {
    const c = []; res.on('data', d => c.push(d));
    res.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString('utf8'))); } catch (e) { fail(new Error('JSON 아님 (HTTP ' + res.statusCode + ')')); } });
  });
  r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', fail);
});
async function page(s, e) {
  for (let t = 0; ; t++) {
    try {
      const j = await getJson(`${BASE}/${KEY}/json/${SERVICE}/${s}/${e}/`);
      const root = j[SERVICE];
      if (!root) throw new Error((j.RESULT && (j.RESULT.CODE + ' ' + j.RESULT.MESSAGE)) || '응답 형식이 다름');
      return { rows: root.row || [], total: Number(root.list_total_count) || 0 };
    } catch (err) { if (t >= 3) throw err; await new Promise(r => setTimeout(r, 1000 * (t + 1))); }
  }
}

(async () => {
  const first = await page(1, 1000);
  const ymd = String((first.rows[0] || {}).YMD || '').trim(), N = first.total;
  console.log(`날짜 ${ymd} · 총 ${N.toLocaleString()}줄 받는 중…`);
  const rows = first.rows.slice(), starts = [];
  for (let s = 1001; s <= N; s += 1000) starts.push(s);
  let k = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (k < starts.length) {
      const s = starts[k++], p = await page(s, Math.min(s + 999, N));
      rows.push(...p.rows);
      if (++done % 20 === 0) console.log(`  ${done}/${starts.length}`);
    }
  }));
  const idx = new Map(), ids = [], pop = [];
  for (const r of rows) {
    const id = String(r.CELL_ID || '').trim(), h = parseInt(r.TT, 10);
    if (!id || !(h >= 0 && h < 24)) continue;
    let i = idx.get(id);
    if (i === undefined) { i = ids.length; idx.set(id, i); ids.push(id); for (let q = 0; q < 24; q++) pop.push(0); }
    const v = String(r.SPOP == null ? '' : r.SPOP).trim();
    pop[i * 24 + h] = v === '*' || v === '' ? 0 : Math.round(Number(v) || 0);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ ymd, service: SERVICE, ids, pop }));
  console.log(`완료 → data/grid.json (격자 ${ids.length.toLocaleString()}개, ${(fs.statSync(OUT).size / 1e6).toFixed(1)}MB)`);
  console.log('격자 ID 예:', ids.slice(0, 3).join(', '));
})().catch(e => { console.error('실패:', e.message); process.exit(1); });

/* ============================================================
 *  서울 열린데이터광장에서 내려받은 생활인구 CSV → data/population.json
 *
 *  1) https://data.seoul.go.kr/dataList/OA-14991/S/1/datasetView.do
 *     '행정동 단위 서울 생활인구(내국인)' → LOCAL_PEOPLE_DONG_YYYYMM.zip 내려받아 압축 풀기
 *  2) node scripts/csv-to-population.js LOCAL_PEOPLE_DONG_202610.csv            (그 달 마지막 날)
 *     node scripts/csv-to-population.js LOCAL_PEOPLE_DONG_202610.csv 20261015   (그 날짜)
 *     node scripts/csv-to-population.js LOCAL_PEOPLE_DONG_202610.csv avg        (그 달 전체 평균)
 *  3) 만들어진 data/population.json 을 GitHub 에 같이 올리면 끝 (CSV 원본은 안 올려도 됨)
 *
 *  - 글자 인코딩(UTF-8 / EUC-KR) 은 자동으로 알아냄
 *  - 열 이름(기준일ID · 시간대구분 · 행정동코드 · 총생활인구수) 으로 찾아서 열 순서가 달라도 됨
 * ============================================================ */
const fs = require('fs'), path = require('path');
const [file, pick = 'last'] = process.argv.slice(2);
if (!file) { console.error('사용법: node scripts/csv-to-population.js 파일.csv [YYYYMMDD | avg]'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'data', 'population.json');

// 인코딩 알아내기: 앞부분을 UTF-8 로 읽어 깨진 글자가 있으면 EUC-KR
const head = Buffer.alloc(65536); const fd = fs.openSync(file, 'r'); const nHead = fs.readSync(fd, head, 0, 65536, 0); fs.closeSync(fd);
const enc = new TextDecoder('utf-8').decode(head.subarray(0, nHead)).includes('�') ? 'euc-kr' : 'utf-8';
const dec = new TextDecoder(enc);

let cols = null, iDate, iHour, iCode, iTot, nRows = 0, rest = '';
const data = new Map();            // 날짜 → Map(행정동코드 → 24개)
const clean = s => s.replace(/^﻿/, '').replace(/^"|"$/g, '').replace(/[?\s]/g, '').trim();
function line(l) {
  if (!l.trim()) return;
  const f = l.split(',').map(clean);
  if (!cols) {
    cols = f;
    const find = (...re) => f.findIndex(c => re.some(r => r.test(c)));
    iDate = find(/기준일/, /STDR_DE/i, /YMD/i); iHour = find(/시간대/, /TMZON/i, /^TT$/i);
    iCode = find(/행정동코드/, /ADSTRD/i, /DNG_CD/i); iTot = find(/총생활인구/, /TOT_LVPOP/i, /SPOP/i);
    if ([iDate, iHour, iCode, iTot].some(i => i < 0)) { console.error('열을 못 찾았습니다. 첫 줄:', f.join(' | ')); process.exit(1); }
    return;
  }
  const d = f[iDate], h = parseInt(f[iHour], 10), c = f[iCode], v = Number(f[iTot]);
  if (!d || !c || !(h >= 0 && h < 24)) return;
  if (!data.has(d)) data.set(d, new Map());
  const m = data.get(d); if (!m.has(c)) m.set(c, new Array(24).fill(0));
  m.get(c)[h] = Number.isFinite(v) ? v : 0;                                        // '*'(3명 이하) → 0
  nRows++;
}

fs.createReadStream(file, { highWaterMark: 1 << 20 })
  .on('data', buf => { const t = rest + dec.decode(buf, { stream: true }); const ls = t.split(/\r?\n/); rest = ls.pop(); ls.forEach(line); })
  .on('end', () => {
    line(rest + dec.decode());
    const dates = [...data.keys()].sort();
    if (!dates.length) { console.error('읽은 자료가 없습니다'); process.exit(1); }
    console.log(`읽음: ${nRows.toLocaleString()}줄 · 날짜 ${dates[0]} ~ ${dates[dates.length - 1]} (${dates.length}일) · 인코딩 ${enc}`);
    let date, byCode;
    if (pick === 'avg') {                                                          // 그 달 전체 평균
      date = `${dates[0]}-${dates[dates.length - 1]}`; byCode = new Map();
      data.forEach(m => m.forEach((a, c) => { if (!byCode.has(c)) byCode.set(c, new Array(24).fill(0)); const b = byCode.get(c); a.forEach((v, h) => b[h] += v / dates.length); }));
    } else {
      date = pick === 'last' ? dates[dates.length - 1] : pick;
      byCode = data.get(date);
      if (!byCode) { console.error(`${date} 자료가 없습니다. 있는 날짜: ${dates.join(', ')}`); process.exit(1); }
    }
    const codes = [...byCode.keys()].sort();
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ date, service: 'LOCAL_PEOPLE_DONG (CSV)', updated: new Date().toISOString(), codes, vals: codes.map(c => byCode.get(c).map(v => Math.round(v))) }));
    console.log(`완료 → data/population.json (${date}, 행정동 ${codes.length}개, ${(fs.statSync(OUT).size / 1e3).toFixed(0)}KB)`);
  });

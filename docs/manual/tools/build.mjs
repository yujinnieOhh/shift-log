import { chromium } from 'playwright-core';
import fs from 'fs';
import { slides } from './slides.mjs';
const D = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(/\/$/, '');
const OUTDIR = process.argv[2] || D + '/..';
fs.mkdirSync(OUTDIR + '/images', { recursive: true });
const FONT = '../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2';
const src = (n) => fs.existsSync(`${D}/img/${n}.png`) ? `${D}/img/${n}.png` : `${OUTDIR}/images/${n}.png`;
const dim = (n) => { const b = fs.readFileSync(src(n)); return { w: b.readUInt32BE(16) / 2, h: b.readUInt32BE(20) / 2 }; };
const used = new Set();
const img = (n, cls = '') => { used.add(n); return `<img class="shot ${cls}" src="images/${n}.png">`; };
const num = {}; slides.forEach((s, i) => num[s.id] = i + 1);
const parts = ['0 시작하기', '1 일지', '2 날짜와 일정', '3 검색', '4 영화', '5 온도', '6 관리', '7 피드백', '8 이럴 땐'];
const firstOf = p => slides.findIndex(s => s.part === p) + 1;

function steps(list) {
  return `<ol class="steps">${list.map(([n, t]) => `<li>${n === '' ? '<span class="dot"></span>' : `<span class="n">${n}</span>`}<div>${t}</div></li>`).join('')}</ol>`;
}
function head(s) { return `<header><span class="part">${s.part}</span><h1>${s.title}</h1></header>`; }
function body(s) {
  if (s.type === 'cover') return `<div class="cv"><div class="ctext"><div class="kicker">영화관 매니저 인수인계</div><h1>교대일지<br>사용 설명서</h1><p>메모장 대신 쓰는 인수인계 일지</p><div class="meta">2026년 12월 · 2주 시범운영용</div><div class="hint">모르는 게 있으면 화면 오른쪽 아래 <b>피드백</b> 버튼에 남겨 주세요.</div></div><div class="cimg">${img('hero')}</div></div>`;
  if (s.type === 'text') return head(s) + `<div class="textbody">${s.body}</div>`;
  if (s.type === 'toc') {
    const rows = [['처음 시작할 때', ['login', 'overview1']], ['인수인계 한 줄 남기기', ['write', 'status']], ['쓴 내용 고치기 · 지우기', ['edit', 'menu', 'delete']],
      ['며칠 동안 계속 보여야 하는 일', ['important']], ['다음 주 일정 미리 적기', ['future', 'upcoming']], ['지난 기록 찾기', ['search']],
      ['영화 관련 기록 모아 보기', ['tag', 'moviedetail']], ['상영관 온도 적기', ['temptable']], ['냉난방 켜고 끈 것 적기', ['aircon', 'airconchange']],
      ['영화 추가 · 종영 · KDM', ['manageadd', 'managebulk', 'manageedit']], ['위클리 할 일 바꾸기', ['weekly']], ['뭔가 이상할 때', ['faq']]];
    return head(s) + `<div class="toc"><table class="quick">${rows.map(([t, ids]) => `<tr><td>${t}</td><td>${ids.map(i => `<span class="pg">${num[i]}쪽</span>`).join(' ')}</td></tr>`).join('')}</table>
    <div class="chap"><h2>차례</h2>${parts.map(p => `<div><span>${p}</span><b>${firstOf(p)}쪽</b></div>`).join('')}
    <p class="legend"><span class="n">1</span> 그림의 보라색 번호와 설명의 번호가 같아요.<br><kbd>Enter</kbd> 처럼 네모 안 글자는 키보드 키예요.</p></div></div>`;
  }
  if (s.type === 'img') {
    const { w, h } = dim(s.img); const wide = s.layout ? s.layout === 'stack' : w / h > 2.6;
    if (wide) return head(s) + `<div class="stack"><div class="frame">${img(s.img)}</div>${steps(s.steps)}</div>`;
    const extra = s.extra ? `<div class="frame small">${img(s.extra)}<div class="cap">마우스를 올리면 비고가 보여요</div></div>` : '';
    return head(s) + `<div class="side"><div class="left"><div class="frame">${img(s.img)}</div>${extra}</div>${steps(s.steps)}</div>`;
  }
  if (s.type === 'two') {
    const wide = s.layout ? s.layout === 'stack' : s.imgs.every(n => { const { w, h } = dim(n); return w / h > 2.6; });
    const frames = s.imgs.map((n, i) => `<div class="frame">${img(n)}${s.caps?.[i] ? `<div class="cap">${s.caps[i]}</div>` : ''}</div>`).join('');
    if (wide) return head(s) + `<div class="stack"><div class="frames col">${frames}</div>${steps(s.steps)}</div>`;
    return head(s) + `<div class="side"><div class="left frames row">${frames}</div>${steps(s.steps)}</div>`;
  }
}
const css = `
@font-face{font-family:P;src:url(${FONT}) format('woff2');font-weight:100 900}
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:P,sans-serif;color:#22201c;background:#fff;word-break:keep-all}
section{width:1280px;height:720px;position:relative;overflow:hidden;padding:40px 56px 48px;background:#FAF8F5;page-break-after:always;display:flex;flex-direction:column}
header{display:flex;align-items:baseline;gap:16px;margin-bottom:22px}
header h1{font-size:34px;font-weight:800;margin:0;letter-spacing:-.5px}
.part{font-size:15px;font-weight:700;color:#6D28D9;background:#EDE9FE;border-radius:999px;padding:5px 14px;white-space:nowrap}
footer{position:absolute;left:56px;right:56px;bottom:16px;display:flex;justify-content:space-between;font-size:13px;color:#9a948a}
.side{flex:1;display:flex;gap:36px;min-height:0}
.left{flex:0 0 62%;display:flex;flex-direction:column;gap:12px;min-height:0;justify-content:center}
.frame{background:#fff;border:1px solid #e4dfd6;border-radius:14px;padding:10px;box-shadow:0 4px 18px rgba(0,0,0,.06);display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:0;flex:1 1 auto}
.frame.small{flex:0 0 auto;max-height:150px}
.shot{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;min-height:0}
.frame .shot{flex:1 1 auto}
.cap{font-size:14px;color:#6b655b;margin-top:6px;font-weight:600}
.frames.row{flex-direction:column}
.stack{flex:1;display:flex;flex-direction:column;gap:22px;min-height:0}
.stack>.frame{flex:0 1 auto;max-height:52%}
.frames.col{display:flex;flex-direction:column;gap:12px;flex:0 1 auto;max-height:58%;min-height:0}
.stack .steps{columns:2;column-gap:40px;flex:0 0 auto}
.steps{list-style:none;margin:0;padding:0;flex:1;display:flex;flex-direction:column;gap:14px;justify-content:center;font-size:19px;line-height:1.55}
.stack .steps{display:block}
.stack .steps li{break-inside:avoid;margin-bottom:12px}
.steps li{display:flex;gap:12px;align-items:flex-start}
.n{flex:0 0 28px;height:28px;border-radius:50%;background:#7C3AED;color:#fff;font-weight:800;font-size:16px;display:inline-flex;align-items:center;justify-content:center;margin-top:2px}
.dot{flex:0 0 28px;display:inline-flex;justify-content:center;margin-top:12px}.dot:before{content:'';width:7px;height:7px;border-radius:50%;background:#b9b2a6}
b{font-weight:700}
.need{color:#C62828}.plan{color:#1B7F3B}.done{color:#1F45A8}.warn{color:#B45309}
kbd{font-family:P,sans-serif;font-size:.85em;font-weight:700;border:1.5px solid #8a8378;border-bottom-width:3px;border-radius:6px;padding:0 7px;background:#fff;white-space:nowrap}
.textbody{flex:1;display:flex;flex-direction:column;justify-content:center;font-size:21px;line-height:1.6}
table.cmp,table.faq,table.quick{border-collapse:collapse;width:100%;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,.06)}
.cmp th{background:#22201c;color:#fff;text-align:left;padding:12px 20px;font-size:19px}
.cmp td,.faq td,.quick td{padding:11px 20px;border-top:1px solid #eee8de;font-size:19px}
.cmp td:first-child{color:#6b655b;width:46%}
.faq td:first-child,.quick td:first-child{font-weight:700;width:34%;background:#F5F2EC}
.callout{margin-top:22px;background:#EDE9FE;border-radius:12px;padding:14px 20px;font-size:20px}
.toc{flex:1;display:flex;gap:36px;align-items:flex-start}
.quick{flex:0 0 64%}.quick td{font-size:17px;padding:8px 18px}.quick td:first-child{width:auto}
.pg{display:inline-block;background:#EDE9FE;color:#6D28D9;font-weight:700;border-radius:8px;padding:1px 10px;margin-right:4px;font-size:16px}
.chap{flex:1}.chap h2{margin:0 0 10px;font-size:22px}.chap div{display:flex;justify-content:space-between;border-bottom:1px dashed #d8d1c5;padding:7px 2px;font-size:18px}
.legend{margin-top:22px;font-size:16px;line-height:1.9;color:#4a453d}.legend .n{display:inline-flex;width:24px;height:24px;font-size:14px;vertical-align:middle;margin-right:6px}
.flow{display:flex;align-items:center;gap:14px;margin-bottom:34px;justify-content:center}.flow span{font-size:30px;color:#9a948a}
.st{border-radius:14px;padding:16px 26px;font-size:26px;font-weight:800;text-align:center;min-width:190px;background:#fff;border:2px solid}
.st small{display:block;font-size:15px;font-weight:600;margin-top:4px;color:#6b655b}
.st.up{border-color:#1B7F3B;color:#1B7F3B}.st.on{border-color:#22201c}.st.end{border-color:#B45309;color:#B45309}.st.off{border-color:#b9b2a6;color:#8a8378}
ul.big{margin:0;padding-left:26px}ul.big li{margin:6px 0}
section.cover{padding:0;background:#22201c;color:#fff}
.cv{display:flex;height:100%}.ctext{flex:0 0 46%;padding:80px 0 0 72px}
.kicker{color:#C4B5FD;font-weight:700;font-size:20px}.cover h1{font-size:64px;line-height:1.15;margin:18px 0;font-weight:900;letter-spacing:-1px}
.cover p{font-size:24px;color:#e8e3da;margin:0}.meta{margin-top:40px;font-size:18px;color:#b9b2a6}
.hint{position:absolute;left:72px;bottom:64px;font-size:17px;color:#e8e3da;max-width:460px;line-height:1.6}.hint b{color:#C4B5FD}
.cimg{flex:1;display:flex;align-items:center;padding-right:48px}.cimg .shot{border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.4);max-height:560px}
`;
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>교대일지 사용 설명서</title><style>${css}</style></head><body>
${slides.map((s, i) => `<section class="${s.type === 'cover' ? 'cover' : ''}">${body(s)}${s.type === 'cover' ? '' : `<footer><span>교대일지 사용 설명서</span><span>${i + 1} / ${slides.length}</span></footer>`}</section>`).join('\n')}
</body></html>`;
for (const n of used) if (src(n) !== `${OUTDIR}/images/${n}.png`) fs.copyFileSync(src(n), `${OUTDIR}/images/${n}.png`);
fs.writeFileSync(OUTDIR + '/manual.html', html);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('file://' + OUTDIR + '/manual.html', { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: OUTDIR + '/교대일지_사용설명서.pdf', width: '1280px', height: '720px', printBackground: true });
// 앱 관리 탭에서 여는 사본(public/manual/manual.pdf). 기본 위치로 만들 때만 덮어쓴다.
if (!process.argv[2]) { fs.mkdirSync(D + '/../../../public/manual', { recursive: true }); fs.copyFileSync(OUTDIR + '/교대일지_사용설명서.pdf', D + '/../../../public/manual/manual.pdf'); }
// 미리보기 PNG (검토용)
fs.mkdirSync(D + '/preview', { recursive: true });
const n = await p.locator('section').count();
for (let i = 0; i < n; i++) await p.locator('section').nth(i).screenshot({ path: `${D}/preview/${String(i + 1).padStart(2, '0')}.png` });
await b.close();
console.log('slides', n);

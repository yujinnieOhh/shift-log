import { chromium } from 'playwright-core';
import { open, D, BASE } from './lib.mjs';
const OUT = D + '/img/';
const only = process.argv.slice(2);
const { ctx, page } = await open({ height: 1400 });
page.setDefaultTimeout(8000);
await ctx.addInitScript(() => { try { Object.keys(localStorage).filter(k => k.startsWith('shiftlog:draft:')).forEach(k => localStorage.removeItem(k)); } catch {} });
const WINTER = '/movies/1968900c-28f9-47af-9078-8f914fc2aa00';

async function prep() {
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important} *{caret-color:transparent!important}' });
  await page.evaluate(() => document.querySelectorAll('li').forEach(li => { if (li.textContent.includes('테스트 영화') || li.textContent.includes('glglddh')) li.remove(); }));
}
async function go(path) { await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); await prep(); }
async function clear() { await page.evaluate(() => document.getElementById('__ann')?.remove()); }
async function mark(items) {
  const boxes = [];
  for (const it of items) {
    const b = await it[0].boundingBox({ timeout: 2500 }).catch(() => null);
    if (!b) { console.log('  no box for mark', it[1]); continue; }
    boxes.push({ ...b, n: it[1], pos: it[2] || 'tl' });
  }
  await page.evaluate((boxes) => {
    document.getElementById('__ann')?.remove();
    const root = document.createElement('div'); root.id = '__ann';
    root.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    for (const b of boxes) {
      const r = document.createElement('div');
      r.style.cssText = `position:fixed;left:${b.x - 5}px;top:${b.y - 5}px;width:${b.width + 10}px;height:${b.height + 10}px;border:3px solid #7C3AED;border-radius:9px;box-shadow:0 0 0 2px rgba(255,255,255,.8)`;
      const c = document.createElement('div'); c.textContent = b.n;
      const pos = { tl: 'left:-16px;top:-16px', tr: 'right:-16px;top:-16px', l: 'left:-34px;top:50%;margin-top:-13px', r: 'right:-34px;top:50%;margin-top:-13px' }[b.pos];
      c.style.cssText = `position:absolute;${pos};width:26px;height:26px;border-radius:50%;background:#7C3AED;color:#fff;font:700 15px/26px Pretendard,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`;
      r.appendChild(c); root.appendChild(r);
    }
    document.body.appendChild(root);
  }, boxes);
}
async function clipOf(locs, pad = 24) {
  let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
  for (const l of locs) { const b = await l.boundingBox({ timeout: 2500 }).catch(() => null); if (!b) { console.log('  no box for clip'); continue; } x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height); }
  const vp = page.viewportSize();
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad); x2 = Math.min(vp.width, x2 + pad); y2 = Math.min(vp.height, y2 + pad);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}
async function snap(name, clipLocs, pad) {
  await page.waitForTimeout(400);
  const clip = Array.isArray(clipLocs) ? await clipOf(clipLocs, pad) : clipLocs;
  await page.screenshot({ path: OUT + name + '.png', clip });
  console.log('ok', name);
}
const R = (n, o) => page.getByRole(n, o);
const main = () => page.locator('main');
const shots = {};
const S = (name, fn) => { shots[name] = fn; };

// ---------- 0. 시작
S('login', async () => {  // crop below
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  const f = await p.locator('form').first().boundingBox(); await p.screenshot({ path: OUT + 'login.png', clip: { x: f.x - 120, y: f.y - 110, width: f.width + 240, height: f.height + 170 } }); await b.close(); console.log('ok login');
});
S('overview', async () => {
  await go('/');
  const dn = page.locator('main > div').filter({ has: R('button', { name: /매니저A/ }) }).first();
  const card = R('group', { name: '카테고리' }).locator('xpath=ancestor::*[.//textarea][1]');
  { const t0 = await clipOf([page.getByRole('banner'), card], 0);
    await page.screenshot({ path: OUT + 'hero.png', clip: { x: 220, y: 0, width: 840, height: t0.height + 24 } }); }
  await mark([[page.getByRole('navigation', { name: '주 메뉴' }), 1], [R('heading', { level: 1 }), 2], [R('search').first(), 3], [dn, 4, 'l'], [card, 5, 'l']]);
  const top = await clipOf([page.getByRole('banner'), card], 0);
  await page.screenshot({ path: OUT + 'overview-top.png', clip: { x: 220, y: 0, width: 840, height: top.height + 24 } }); console.log('ok overview-top');
  await clear();
  const imp = R('region', { name: /^중요/ }); const up = R('region', { name: /다가오는 일정/ });
  await mark([[imp, 1, 'l'], [R('region', { name: '운영 항목' }), 2, 'l'], [up, 3, 'l']]);
  const c = await clipOf([imp, up], 30);
  await page.screenshot({ path: OUT + 'overview-bottom.png', clip: { x: 220, y: c.y, width: 840, height: c.height } }); console.log('ok overview-bottom');
});
S('saving', async () => {
  await go('/');
  const t = R('textbox', { name: '운영 항목 내용 수정' }).nth(1);
  await t.click(); await page.keyboard.press('End'); await page.keyboard.type(' (14시)');
  await page.waitForTimeout(150);
  const row = t.locator('xpath=ancestor::li[1]');
  await snap('saving-typing', [row], 16);
  await page.waitForTimeout(2500);
  await snap('saving-saved', [row], 16);
  for (let i = 0; i < 6; i++) await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await page.waitForTimeout(2000);
});
// ---------- 1. 일지
S('write', async () => {
  await go('/');
  await R('group', { name: '카테고리' }).getByRole('button', { name: '운영', exact: true }).click();
  const box = R('textbox', { name: '내용', exact: true });
  await box.fill('2관 G열 12번 좌석 팔걸이 흔들림');
  const card = R('group', { name: '카테고리' }).locator('xpath=ancestor::*[.//textarea][1]');
  await mark([[R('group', { name: '카테고리' }).getByRole('button', { name: '운영', exact: true }), 1], [box, 2], [R('button', { name: '추가', exact: true }), 3, 'tr']]);
  await snap('write', [card], 28);
  await R('group', { name: '상태' }).first().getByRole('button', { name: '필요', exact: true }).click();
  await page.waitForTimeout(300);
  await mark([[R('group', { name: '상태' }).first(), 1], [box, 2]]);
  await snap('write-status', [card], 28);
  await R('group', { name: '상태' }).first().getByRole('button', { name: '필요', exact: true }).click();
  await box.fill('');
});
S('custom-cat', async () => {
  await go('/');
  await R('button', { name: '＋ 직접 입력' }).click(); await page.waitForTimeout(300);
  const inp = R('textbox', { name: '직접 입력 카테고리' });
  await inp.fill('시설');
  await mark([[inp, 1]]);
  await snap('custom-cat', [R('group', { name: '카테고리' })], 24);
});
S('list', async () => {
  await go('/');
  const imp = R('region', { name: /^중요/ });
  const ops = R('region', { name: '운영 항목' });
  const yeong = R('region', { name: '영사 항목' });
  await mark([[ops.getByRole('heading'), 1, 'l'], [ops.getByText('필요', { exact: true }).first(), 2, 'tr'], [yeong.getByRole('link').first(), 3, 'tr'],
    [ops.getByRole('button', { name: '운영 항목 중요 표시' }).first(), 4, 'tr'], [ops.getByRole('button', { name: '운영 항목 더보기' }).first(), 5, 'tr']]);
  await snap('list', [imp, yeong], 30);
});
S('important', async () => {
  await go('/');
  const imp = R('region', { name: /^중요/ });
  await mark([[imp.getByRole('heading'), 2, 'l'], [imp.getByRole('button', { name: /중요 (표시|해제)/ }).first(), 1, 'tr']]);
  await snap('important', [imp], 30);
});
S('menu', async () => {
  await go('/');
  await R('region', { name: '영사 항목' }).getByRole('button', { name: '영사 항목 더보기' }).click(); await page.waitForTimeout(400);
  const m = R('menu');
  await snap('menu', [m, R('region', { name: '영사 항목' })], 24);
  await R('menuitem', { name: '상태 변경' }).click(); await page.waitForTimeout(400);
  await snap('menu-status', [R('menu'), R('region', { name: '영사 항목' })], 24);
});
S('move', async () => {
  await go('/');
  await R('button', { name: '매점 항목 더보기' }).first().click();
  await R('menuitem', { name: '다른 날짜로 옮기기' }).click(); await page.waitForTimeout(500);
  await snap('move', [R('dialog')], 16);
  await page.keyboard.press('Escape');
  await go('/');
  await R('button', { name: '매점 항목 더보기' }).first().click();
  await R('menuitem', { name: '다른 날짜에도 쓰기' }).click(); await page.waitForTimeout(500);
  await snap('copy', [R('dialog')], 16);
  await page.keyboard.press('Escape');
  await go('/');
  await R('button', { name: '매점 항목 더보기' }).first().click();
  await R('menuitem', { name: '삭제' }).click(); await page.waitForTimeout(500);
  await snap('delete', [R('dialog')], 16);
  await page.keyboard.press('Escape');
});
S('daynote', async () => {
  await go('/');
  const dn = page.locator('main > div').filter({ has: R('button', { name: /매니저A/ }) }).first();
  await mark([[R('button', { name: /매니저A/ }), 1], [R('textbox', { name: /기본 정보/ }), 2], [R('region', { name: '위클리 할 일' }).getByRole('button').first(), 3], [R('checkbox', { name: '매점 재고 확인' }), 4, 'l']]);
  await snap('daynote', [dn], 30);
});
// ---------- 2. 날짜
S('datebar', async () => {
  await go('/');
  await mark([[R('link', { name: '이전 날' }), 1], [R('link', { name: '다음 날' }), 2], [main().getByText('오늘', { exact: true }).first(), 3], [R('button', { name: '달력에서 날짜 선택' }), 4, 'tr']]);
  await snap('datebar', [R('link', { name: '이전 날' }), R('button', { name: '달력에서 날짜 선택' })], 28);
  await go('/?date=2026-12-05');
  await mark([[R('link', { name: /오늘로/ }).or(main().getByText('오늘로')).first(), 3, 'tr']]);
  await snap('datebar-past', [R('link', { name: '이전 날' }), R('button', { name: '달력에서 날짜 선택' })], 28);
});
S('future', async () => {
  await go('/');
  await R('group', { name: '카테고리' }).getByRole('button', { name: '단체관람', exact: true }).click();
  const box = R('textbox', { name: '내용', exact: true });
  await page.locator('main input[type=date]').first().fill('2026-12-11');
  await page.waitForTimeout(300);
  await box.fill('14:00 △△초등학교 단체관람 5관 학생 60명');
  await page.waitForTimeout(400);
  const card = R('group', { name: '카테고리' }).locator('xpath=ancestor::*[.//textarea][1]');
  await mark([[R('button', { name: '저장할 날짜 바꾸기' }), 1], [box, 2]]);
  await snap('future', [card], 28);
  await box.fill('');
});
S('upcoming', async () => {
  await go('/');
  const up = R('region', { name: /다가오는 일정/ });
  await mark([[up.getByRole('list', { name: '영화 알림' }), 1, 'l'], [up.getByRole('list').last(), 2, 'l']]);
  await snap('upcoming', [up], 40);
});
// ---------- 3. 검색
S('search', async () => {
  await go('/');
  const sb = R('searchbox', { name: '전체 날짜 검색' });
  await sb.fill('필터');
  await mark([[sb, 1], [R('button', { name: '검색', exact: true }), 2, 'tr']]);
  await snap('search-box', [R('link', { name: '이전 날' }), R('button', { name: '검색', exact: true })], 24);
  await go('/search?q=' + encodeURIComponent('필터'));
  await mark([[main().getByRole('listitem').first(), 3, 'l']]);
  await snap('search-result', [main().locator('search'), main().getByRole('list').first()], 28);
  await main().getByRole('listitem').first().getByRole('link').click();
  await page.waitForTimeout(1800); await prep();
  const row = page.locator('[id^="e-e3206fe3"]');
  await snap('search-jump', [row.locator('xpath=ancestor::section[1]')], 40);
});
// ---------- 4. 영화
S('tag', async () => {
  await go('/');
  await R('region', { name: '영사 항목' }).getByRole('button', { name: '영사 항목 더보기' }).click();
  await R('menuitem', { name: '영화 태그' }).click(); await page.waitForTimeout(500);
  await prep();
  const dlg = R('dialog');
  await snap('tag', [dlg], 12);
  await page.keyboard.press('Escape');
});
S('movies', async () => {
  await go('/movies');
  await page.evaluate(() => { const lists = document.querySelectorAll('main ul'); const ul = lists[0]; [...ul.children].slice(5).forEach(li => li.remove()); });
  const w = main().getByRole('link', { name: /겨울 산책/ });
  const n = main().getByRole('link', { name: /새해 첫날/ });
  await mark([[w.getByText('차주종영').first(), 1, 'tr'], [n.getByText(/KDM|D-4/).first(), 2, 'tr'], [n.getByText(/차주개봉/).first(), 3, 'tr']]);
  await snap('movies', [main().getByRole('heading', { level: 1 }), n], 28);
  await clear();
  const icon = w.locator('svg').first();
  await icon.hover(); await page.waitForTimeout(500);
  const wb = await w.boundingBox();
  await page.screenshot({ path: OUT + 'movies-note.png', clip: { x: wb.x - 10, y: wb.y - 14, width: 520, height: wb.height + 80 } }); console.log('ok movies-note');
});
S('movie-detail', async () => {
  await go(WINTER);
  await mark([[R('heading', { level: 1 }), 1], [R('button', { name: '상태·KDM 고치기' }), 2, 'tr'], [main().getByRole('listitem').first(), 3, 'l']]);
  await snap('movie-detail', [main()], 10);
  await clear();
  await R('button', { name: '상태·KDM 고치기' }).click(); await page.waitForTimeout(400);
  await snap('movie-detail-edit', [main().getByRole('heading', { level: 1 }), main().locator('form').first()], 24);
});
// ---------- 5. 온도
S('temp', async () => {
  await go('/temperature');
  await mark([[R('region', { name: '냉난방', exact: true }), 1, 'l'], [R('region', { name: '상영관 온도' }), 2, 'l'], [R('region', { name: /관별 가동 기록/ }), 3, 'l']]);
  await page.screenshot({ path: OUT + 'temp.png', clip: { x: 0, y: 0, width: 1280, height: 1000 } }); console.log('ok temp');
  await clear();
  const tbl = R('region', { name: '상영관 온도' });
  const now = tbl.getByRole('row', { name: /^15:00/ });
  await mark([[now.getByRole('rowheader'), 1, 'l'], [R('textbox', { name: '15시 1관 온도', exact: true }).locator('xpath=..'), 2], [tbl.getByRole('row', { name: /^16:00/ }).getByRole('cell').nth(1), 3],
    [tbl.getByRole('button', { name: '직전 값으로 채우기' }).first(), 4], [now.getByRole('button', { name: '기록 안 함' }), 5, 'tr'], [tbl.getByRole('button', { name: /07:00/ }).first(), 6]]);
  await snap('temp-table', [tbl], 20);
});
S('aircon', async () => {
  await go('/temperature');
  const reg = R('region', { name: '냉난방', exact: true });
  await mark([[reg.getByRole('button', { name: '1관 켜짐, 누르면 끄기' }), 1], [reg.getByRole('button', { name: '3관 꺼짐, 누르면 켜기' }), 2], [R('button', { name: '가동 관 변경' }), 3, 'tr']]);
  await snap('aircon', [reg], 24);
  await clear();
  await R('button', { name: '가동 관 변경' }).click(); await page.waitForTimeout(400);
  await reg.getByRole('checkbox', { name: '3관' }).check(); await page.waitForTimeout(300);
  await reg.getByRole('textbox', { name: '실제로 바꾼 시각' }).fill('15:30');
  await mark([[reg.getByRole('group', { name: /켜 둘 관/ }), 1, 'l'], [reg.getByRole('textbox', { name: '실제로 바꾼 시각' }), 2], [reg.getByRole('button', { name: '적용' }), 3, 'tr']]);
  await snap('aircon-change', [R('button', { name: '가동 관 변경' }), reg.getByRole('group', { name: /켜 둘 관/ }), reg.getByRole('button', { name: '적용' })], 40);
});
S('bars', async () => {
  await go('/temperature');
  const sec = R('region', { name: /관별 가동 기록/ });
  await sec.scrollIntoViewIfNeeded();
  const seg = sec.getByRole('button', { name: /^1관 09:10/ });
  await seg.hover(); await page.waitForTimeout(500);
  await snap('bars', [sec], 20);
  await page.mouse.move(5, 5);
  await mark([[sec.getByText(/째 ON/).first(), 1, 'tr'], [sec.getByText(/합계/).first(), 2, 'tr'], [page.getByRole('button', { name: '＋ 구간 직접 추가' }), 3, 'tr']]);
  await snap('bars-marked', [sec], 20);
  await clear();
  await seg.click(); await page.waitForTimeout(500);
  await snap('bars-edit', [R('dialog')], 16);
  await page.keyboard.press('Escape');
  await R('button', { name: '＋ 구간 직접 추가' }).click(); await page.waitForTimeout(400);
  await snap('bars-add', [R('dialog')], 16);
  await page.keyboard.press('Escape');
});
// ---------- 6. 관리
S('manage', async () => {
  await go('/manage');
  const sec = R('region', { name: '영화' });
  await sec.getByRole('textbox', { name: '영화 이름' }).fill('주토피아 2');
  await sec.getByRole('group', { name: '상태' }).first().getByRole('button', { name: '차주개봉', exact: true }).click();
  await sec.getByRole('textbox', { name: 'KDM 만료일' }).first().fill('2027-01-31');
  await page.waitForTimeout(300);
  const addCard = sec.getByRole('heading', { name: '영화 추가' }).locator('xpath=..');
  await mark([[sec.getByRole('textbox', { name: '영화 이름' }), 1], [sec.getByRole('group', { name: '상태' }).first().getByRole('button', { name: '차주개봉' }).locator('xpath=..'), 2], [sec.getByRole('textbox', { name: '개봉일' }), 3],
    [sec.getByRole('textbox', { name: 'KDM 만료일' }).first(), 4], [sec.getByRole('textbox', { name: '비고' }), 5], [sec.getByRole('button', { name: '추가', exact: true }), 6, 'tr']]);
  await snap('manage-add', [addCard], 30);
  await clear();
  await go('/manage');
  const list = R('region', { name: '영화' }).getByRole('list').first();
  await mark([[R('button', { name: /^영화 목록/ }), 1], [R('checkbox', { name: '겨울 산책(예시) 고르기' }), 2, 'l'], [R('button', { name: '겨울 산책(예시) 수정' }), 3, 'tr'], [R('button', { name: '겨울 산책(예시) 삭제' }), 4, 'tr']]);
  await snap('manage-list', [R('button', { name: /^영화 목록/ }), list.getByRole('listitem').nth(3)], 30);
  await clear();
  const items = list.getByRole('listitem');
  await items.nth(0).getByRole('checkbox').check();
  await items.nth(1).getByRole('checkbox').check(); await page.waitForTimeout(300);
  const bulk = R('group', { name: '고른 영화 한꺼번에 바꾸기' });
  await mark([[items.nth(0).getByRole('checkbox'), 1, 'l'], [items.nth(1).getByRole('checkbox'), 1, 'l'], [bulk.getByRole('button', { name: '상영중' }).locator('xpath=..'), 2], [bulk.getByRole('textbox', { name: 'KDM 만료일' }), 3], [bulk.getByRole('button', { name: '적용' }), 4, 'tr']]);
  await snap('manage-bulk', [bulk, items.nth(2)], 24);
  await clear();
  await go('/manage');
  await R('button', { name: '새해 첫날(예시) 수정' }).click(); await page.waitForTimeout(400);
  const form = page.locator('form').filter({ has: R('button', { name: '저장' }) }).first();
  await mark([[form.getByRole('textbox', { name: 'KDM 만료일' }), 1], [form.getByRole('button', { name: '저장' }), 2, 'tr']]);
  await snap('manage-edit', [form], 24);
  await clear();
  await go('/manage');
  await R('button', { name: '겨울 산책(예시) 삭제' }).click(); await page.waitForTimeout(600);
  await snap('manage-delete', [R('dialog')], 16);
  await page.keyboard.press('Escape');
});
S('weekly-manage', async () => {
  await go('/manage');
  const wk = R('region', { name: '위클리 할 일' });
  await wk.getByRole('textbox', { name: '할 일' }).fill('소화기 점검');
  for (const d of ['월', '목']) await wk.getByRole('group', { name: '요일' }).getByRole('button', { name: d, exact: true }).click().catch(() => {});
  // 폼이 직전 값을 기억할 수 있어 상태 정리: 수만 켜기
  const g = wk.getByRole('group', { name: '요일' });
  for (const d of ['월', '화', '수', '목', '금', '토', '일']) {
    const b = g.getByRole('button', { name: d, exact: true });
    const on = (await b.getAttribute('aria-pressed')) === 'true';
    if (on !== (d === '수')) await b.click();
  }
  await wk.getByRole('radio', { name: '매달 정해진 주만' }).check(); await page.waitForTimeout(200);
  const wg = wk.getByRole('group', { name: '몇째 주' });
  for (const w of ['첫째', '둘째', '셋째', '넷째', '다섯째', '마지막']) {
    const b = wg.getByRole('button', { name: w, exact: true });
    const on = (await b.getAttribute('aria-pressed')) === 'true';
    if (on !== (w === '둘째' || w === '넷째')) await b.click();
  }
  await page.waitForTimeout(300);
  await mark([[wk.getByRole('list').first(), 1, 'l'], [wk.getByRole('textbox', { name: '할 일' }), 2], [g, 3], [wk.getByRole('group', { name: '반복' }), 4, 'l'], [wk.getByRole('button', { name: '추가', exact: true }), 5, 'tr']]);
  await snap('weekly-manage', [wk], 30);
});
S('feedback', async () => {
  await go('/');
  await R('button', { name: '피드백', exact: true }).click(); await page.waitForTimeout(400);
  const ta = page.getByPlaceholder(/날짜 바꾸는 버튼/);
  await ta.fill('온도 표에서 지난 시간대 고치는 방법을 모르겠어요');
  const panel = ta.locator('xpath=ancestor::*[.//button[normalize-space()="보내기"]][1]');
  await mark([[ta, 1], [panel.getByRole('button', { name: '보내기' }), 2, 'tr']]);
  await snap('feedback', [panel, R('button', { name: '피드백', exact: true })], 30);
});

for (const [name, fn] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  try { await fn(); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); }
  await clear().catch(() => {});
}
await ctx.close();

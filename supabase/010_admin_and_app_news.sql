-- 교대일지 스키마 v2.0 (2026-12-07) — 어드민 계정 · 앱 소식 · 피드백 읽기 제한
--
-- ⚠️ 실행 순서
--   0. 어드민 전용 계정을 Authentication > Users 에서 새로 만들어 둔다(매장 계정과 따로, 비밀번호는 매장에 알려 주지 않는다).
--   1. 이 SQL 을 쓰는 앱 버전(어드민 화면이 있는 버전)을 **먼저 배포**하고 Ready 를 확인한다.
--      옛 앱은 피드백을 보낸 뒤 그 행을 다시 읽어 오는데, 이 SQL 뒤에는 매장 계정이 피드백을 읽을 수 없어 보내기가 실패한다.
--   2. 아래 [어드민 지정] 의 이메일 자리를 어드민 계정 이메일로 바꾼 뒤 전체 실행.
--      (리포에 실제 로그인 이메일을 남기지 않으려고 자리만 비워 둔다)
--   3. 맨 아래 확인용 select 로 role 이 맞게 들어갔는지 본다.
--
-- 바뀌는 것
--   - members.role: 'admin'(유진) / 'store'(매장 공유 계정). 나중에 매장이 늘면 여기에 store_id 를 더한다.
--   - is_admin(): 지금 로그인한 계정이 어드민인지.
--   - app_news: 개발자 → 매장 "앱 소식". 어드민만 쓰고·고치고·내린다. 매장 계정은 내리지 않은 글만 읽는다.
--   - feedback: 매장 계정은 보내기만, 읽기·지우기는 어드민만.

-- ===== 계정 역할 =====
alter table members add column if not exists role text not null default 'store'
  check (role in ('admin', 'store'));

create or replace function is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and role = 'admin')
$$;

-- [어드민 지정] 새 어드민 계정을 명단에 넣으면서 admin 으로. 이메일 자리를 바꾸기
insert into members (user_id, note, role)
select id, '어드민 (개발자)', 'admin' from auth.users where email = '어드민-계정-이메일'
on conflict (user_id) do update set role = 'admin';

-- (선택) 예전 lcpo 계정: 계정은 두되 명단에서 빼면 로그인해도 아무 데이터도 못 본다.
-- 매니저들이 쓴 적 있고 비밀번호가 노출된 적 있어서, 당분간 안 쓸 거면 빼 두기를 권한다. 다시 쓰려면 insert 한 줄이면 된다.
-- delete from members where user_id = (select id from auth.users where email = 'lcpo-계정-이메일');

-- ===== 피드백: 매장은 보내기만, 읽기·지우기는 어드민 =====
drop policy if exists "member all" on feedback;
create policy "member insert" on feedback for insert to authenticated with check (is_member());
create policy "admin read"    on feedback for select to authenticated using (is_admin());
create policy "admin delete"  on feedback for delete to authenticated using (is_admin());

-- ===== 앱 소식 =====
create table if not exists app_news (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('업데이트', '피드백 답변', '안내')),
  title      text not null check (length(trim(title)) > 0),
  body       text not null default '',                               -- 줄마다 한 문단. "- " 로 시작하는 줄은 글머리 목록
  posted_at  timestamptz not null default date_trunc('minute', now()), -- 등록 시각(분 단위). 고쳐도 바뀌지 않는다
  edited_at  timestamptz,                                            -- 마지막으로 고친 시각. 고친 적 없으면 null
  is_hidden  boolean not null default false,                         -- 내림(매장 화면에서 안 보임). 지우지 않고 보관
  created_at timestamptz not null default now()
);
create index if not exists idx_app_news_posted on app_news (posted_at desc);

alter table app_news enable row level security;
create policy "read visible"  on app_news for select to authenticated using (is_member() and (not is_hidden or is_admin()));
create policy "admin insert"  on app_news for insert to authenticated with check (is_admin());
create policy "admin update"  on app_news for update to authenticated using (is_admin()) with check (is_admin());
create policy "admin delete"  on app_news for delete to authenticated using (is_admin());

-- 지금까지 앱 안 파일(src/content/appNews.ts)에 있던 글 두 개를 옮긴다. 시각은 그 내용이 커밋된 시각(12/7 20:07).
insert into app_news (kind, title, body, posted_at) values
('업데이트', '날짜 기준선 수정',
 E'날짜 기준선이 기존 00시에서 03시로 변경되었습니다.\n앱 내에서의 하루: 해당일 오전3시 ~ 다음날 오전 2:59\n극성수기 등 자정 넘어까지 매장이 운영되는 경우를 위해 수정된 사안입니다.',
 '2026-12-07 20:07+09'),
('안내', '개발자 -> 매장 안내 사항',
 E'- 새로운 기능이 생기는 등 변동사항이 생기면 여기를 통해 업데이트를 알림을 드릴게요!\n- 새로운 글이 등록되면 글씨가 주황색으로 바뀌고 7일간 유지됩니다. 회색글씨: 새로 확인할 내용 없음\n- 제가 새로운 글을 올리는 날 기준으로 해당일 일지에도 작성이 될건데(앱 업데이트 있음. 이런식으로) 1) 해당일에만 띄울지 2)7일 내내 띄울지 의견주세요',
 '2026-12-07 20:08+09');

-- ===== 확인 =====
-- select u.email, m.role, m.note from members m join auth.users u on u.id = m.user_id;   -- 어드민 계정 = admin, 9113 = store
-- select kind, title, posted_at from app_news order by posted_at desc;

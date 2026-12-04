-- 교대일지 스키마 v1.6 — 기본 카테고리 정리 + 위클리(요일마다 하는 할 일)
-- 005 까지 실행한 프로젝트에 이어서 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행)
-- 전체가 한 번에 실행된다: 중간에 오류가 나면 아무것도 바뀌지 않는다.

-- ===== 1. 기본 카테고리 정리 =====
-- '단관' → '단체관람'.
-- 일지 항목의 카테고리는 이름 글자로 저장돼 있어서, 버튼 이름만 바꾸면 예전 '단관' 항목이 따로 '단관' 묶음으로 남는다.
-- 그래서 이미 '단관'으로 쓴 항목도 함께 '단체관람'으로 바꾼다.
update categories  set name = '단체관람'     where name = '단관';
update log_entries set category = '단체관람' where category = '단관';

-- '프로그램' 추가 (맨 뒤에)
insert into categories (name, sort_order)
select '프로그램', coalesce(max(sort_order), 0) + 1 from categories
on conflict (name) do nothing;

-- ===== 2. 위클리: 요일마다 하는 할 일 =====
-- 일지 맨 위(기본 정보 옆)에 그 날짜에 해당하는 할 일이 체크박스로 나온다.
-- 할 일 자체(규칙)와, 날짜별로 했는지(체크)를 나눠 저장한다.

-- 할 일 목록과 규칙
--   weekdays       하는 요일. 0=일 1=월 2=화 3=수 4=목 5=금 6=토. 여러 개 가능: '{1,4}' = 매주 월·목
--   weeks_of_month 그 달의 몇 번째 그 요일인지. null = 매주.
--                  '{2,4}' = 둘째·넷째 (예: 매달 둘째·넷째 수요일), '{-1}' = 그 달의 마지막
--                  "둘째 수요일" = 그 달에 두 번째로 오는 수요일(8~14일). 달력의 몇째 줄인지가 아니다.
--   starts_on / ends_on  이 할 일이 있었던 기간. 지난 날짜의 일지는 그때 있던 할 일만 보여 준다.
--                  그만둘 때는 행을 지우지 말고 ends_on 에 마지막 날짜를 넣는다(지난 체크 기록이 남는다).
create table weekly_tasks (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (btrim(title) <> ''),
  weekdays       smallint[] not null
                 check (cardinality(weekdays) > 0 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  weeks_of_month smallint[]
                 check (weeks_of_month is null
                        or (cardinality(weeks_of_month) > 0 and weeks_of_month <@ array[1,2,3,4,5,-1]::smallint[])),
  sort_order     int  not null default 0,
  starts_on      date not null default (now() at time zone 'Asia/Seoul')::date,  -- KST 오늘
  ends_on        date check (ends_on is null or ends_on >= starts_on),           -- null = 계속
  created_at     timestamptz not null default now()
);

-- 날짜별 체크. 체크하면 행이 생기고, 체크를 풀면 행을 지운다.
create table weekly_checks (
  task_id    uuid not null references weekly_tasks(id) on delete cascade,
  check_date date not null,                     -- 어느 날짜 일지의 할 일인지 (KST, 앱이 명시 전달)
  checked_at timestamptz not null default now(),
  primary key (task_id, check_date)
);
create index idx_weekly_checks_date on weekly_checks (check_date);

alter table weekly_tasks  enable row level security;
alter table weekly_checks enable row level security;
create policy "member all" on weekly_tasks  for all to authenticated using (is_member()) with check (is_member());
create policy "member all" on weekly_checks for all to authenticated using (is_member()) with check (is_member());

-- ===== 할 일 넣는 법 (목록이 정해지면 이런 식으로 넣는다) =====
-- insert into weekly_tasks (title, weekdays, weeks_of_month, sort_order) values
--   ('매주 월요일에 하는 일',            '{1}',   null,    1),
--   ('매주 월·목요일에 하는 일',         '{1,4}', null,    2),
--   ('매달 둘째·넷째 수요일에 하는 일',  '{3}',   '{2,4}', 3),
--   ('매달 마지막 수요일에 하는 일',     '{3}',   '{-1}',  4);
-- 그만두기:  update weekly_tasks set ends_on = '2026-12-31' where title = '...';

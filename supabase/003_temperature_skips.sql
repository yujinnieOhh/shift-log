-- 교대일지 스키마 v1.3 추가분 (온도기록 "기록 안 함" 시간대) — 002_temperature.sql 뒤에 실행한다.
-- Supabase 대시보드 > SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행)

-- ===== 그 날짜에 온도를 기록하지 않는 시간대 =====
-- 기본은 08~23시 전부 기록. 어느 날 8시대를 기록하지 않는다면 (그 날짜, 8) 한 행을 넣는다.
-- 행이 있으면 "기록 안 함", 없으면 평소대로. 날짜마다 따로라서 다른 날에는 영향이 없다.
create table temperature_skips (
  record_date date not null,
  hour        smallint not null check (hour between 0 and 23),
  created_at  timestamptz not null default now(),
  primary key (record_date, hour)
);

alter table temperature_skips enable row level security;
create policy "member all" on temperature_skips for all to authenticated using (is_member()) with check (is_member());

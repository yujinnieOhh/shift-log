-- 교대일지 스키마 v1.3 (온도기록) — 001_init.sql 을 실행한 프로젝트에 이어서 실행한다.
-- Supabase 대시보드 > SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행)

-- ===== 온도 기록: (날짜 · 시각 · 관) 한 칸이 한 행 =====
create table temperature_records (
  id          uuid primary key default gen_random_uuid(),
  record_date date not null,                                      -- 기록 날짜 (KST, 앱이 명시 전달)
  hour        smallint not null check (hour between 0 and 23),    -- 정시. 앱 화면은 08~22
  screen_no   smallint not null check (screen_no between 1 and 7),
  temp        numeric(3,1) not null,                              -- nn.n ℃. 정상범위는 앱 표시용이라 제약으로 두지 않는다
  created_at  timestamptz not null default now(),                 -- 처음 기록한 시각
  updated_at  timestamptz not null default now(),                 -- 마지막으로 고친 시각
  unique (record_date, hour, screen_no)                           -- 같은 칸은 한 행뿐 (다시 입력하면 덮어쓴다)
);
create trigger trg_temp_updated before update on temperature_records
  for each row execute function set_updated_at();
create index idx_temp_screen_time on temperature_records (screen_no, record_date, hour);

-- ===== 에어컨 켜짐/꺼짐 기록 =====
-- "지금 상태" 한 줄만 두지 않고, 켜고 끈 일을 하나씩 기록으로 남긴다.
--   happened_at = 실제로 켜거나 끈 시각 (나중에 고칠 수 있다)
--   created_at  = 그 기록을 입력한 시각 (자동)
-- 예: 12:15 에 켠 것을 12:32 에 입력 → happened_at 12:15, created_at 12:32.
-- 관별 "지금 상태"는 happened_at 이 가장 늦은 기록을 보면 된다.
create table aircon_events (
  id          uuid primary key default gen_random_uuid(),
  screen_no   smallint not null check (screen_no between 1 and 7),
  is_on       boolean not null,                    -- true = 켬, false = 끔
  happened_at timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_aircon_updated before update on aircon_events
  for each row execute function set_updated_at();
create index idx_aircon_screen_time on aircon_events (screen_no, happened_at desc);
create index idx_aircon_time        on aircon_events (happened_at);

-- ===== RLS: 다른 테이블과 같이 허용 명단(members)의 계정만 =====
alter table temperature_records enable row level security;
alter table aircon_events       enable row level security;

create policy "member all" on temperature_records for all to authenticated using (is_member()) with check (is_member());
create policy "member all" on aircon_events       for all to authenticated using (is_member()) with check (is_member());

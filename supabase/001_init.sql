-- 교대일지 스키마 v1.2 (2026-10-14) — 전용 Supabase 프로젝트용
-- Supabase 대시보드 > SQL Editor 에 그대로 붙여넣고 Run.
-- 온도기록(temperature_records, aircon_state)은 MVP에서 이월돼 이번엔 만들지 않는다.

-- ===== 확장 =====
create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists pg_trgm;    -- 한글 부분검색(ILIKE) 인덱스

-- ===== 공통: updated_at 자동 갱신 =====
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ===== 접근 제어: 허용 계정 명단 =====
-- 로그인했다고 다 통과시키지 않고, 이 명단에 있는 계정(uid)만 통과시킨다.
-- 공개 회원가입이 실수로 켜져 있어도 외부인은 명단에 없으므로 차단된다.
create table members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

create or replace function is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid())
$$;

-- ===== 카테고리 (버튼 목록) =====
create table categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  sort_order int  not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
insert into categories (name, sort_order) values
  ('운영',1),('매점',2),('영사',3),('드리미',4),('단관',5);

-- ===== 영화 목록 (영화 태그용) =====
create table movies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  is_active  boolean not null default true,   -- false = 종영(목록에서 접힘, 기록은 유지)
  created_at timestamptz not null default now()
);

-- ===== 일지 항목 =====
create table log_entries (
  id                uuid primary key default gen_random_uuid(),
  entry_date        date not null,            -- 표시 날짜. 앱이 KST 기준으로 항상 명시 전달(서버 기본값 없음)
  category          text not null,            -- 자유텍스트(목록 or 커스텀)
  content           text not null default '',
  status            text check (status in ('need','plan','done')), -- null = 상태 없음
  status_changed_at timestamptz,              -- 상태가 바뀐 시각(필요/예정/완료/해제 모두). 완료 시각 = status='done'일 때의 이 값
  movie_id          uuid references movies(id) on delete set null,  -- 영화 태그(선택, 한 편)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create or replace function sync_status_changed_at()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status is not null then new.status_changed_at = now(); end if;
  elsif new.status is distinct from old.status then
    new.status_changed_at = now();
  end if;
  return new;
end $$;

create trigger trg_log_updated before update on log_entries
  for each row execute function set_updated_at();
create trigger trg_log_status  before insert or update on log_entries
  for each row execute function sync_status_changed_at();

create index idx_log_entry_date   on log_entries (entry_date, created_at);
create index idx_log_content_trgm on log_entries using gin (content gin_trgm_ops);
create index idx_log_movie        on log_entries (movie_id, entry_date) where movie_id is not null;

-- ===== 피드백 (시범운영, 모든 페이지의 피드백 버튼) =====
create table feedback (
  id         uuid primary key default gen_random_uuid(),
  content    text not null,
  page       text not null,                  -- 남긴 화면 경로 (예: /, /movies)
  user_agent text,
  created_at timestamptz not null default now()
);

-- ===== 최소 사용 로그 (작성·검색·예정 등록·영화 태그·오류) =====
create table usage_events (
  id         uuid primary key default gen_random_uuid(),
  event      text not null,                  -- 예: entry_create, search, schedule_create, movie_tag, error
  page       text,
  meta       jsonb not null default '{}'::jsonb,  -- 부가정보(검색어 길이, 오류 메시지 등). 본문 내용은 넣지 않는다
  created_at timestamptz not null default now()
);
create index idx_usage_event_time on usage_events (event, created_at);

-- ===== RLS: 허용 명단(members)에 있는 로그인 계정만, 그 외 전부 차단 =====
alter table members      enable row level security;
alter table categories   enable row level security;
alter table movies       enable row level security;
alter table log_entries  enable row level security;
alter table feedback     enable row level security;
alter table usage_events enable row level security;

create policy "member read own"  on members      for select to authenticated using (user_id = auth.uid());
create policy "member all"       on categories   for all to authenticated using (is_member()) with check (is_member());
create policy "member all"       on movies       for all to authenticated using (is_member()) with check (is_member());
create policy "member all"       on log_entries  for all to authenticated using (is_member()) with check (is_member());
create policy "member all"       on feedback     for all to authenticated using (is_member()) with check (is_member());
create policy "member all"       on usage_events for all to authenticated using (is_member()) with check (is_member());

-- ===== 공유 계정을 명단에 등록 =====
-- 대시보드 Authentication > Users 에서 공유 계정을 먼저 만든 뒤, 아래 이메일을 바꿔서 실행.
-- insert into members (user_id, note)
-- select id, '매장 공유 계정' from auth.users where email = 'shiftlog@example.com';

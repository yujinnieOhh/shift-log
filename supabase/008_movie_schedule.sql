-- 교대일지 스키마 v1.8 — 영화 상태 4가지(날짜로 자동) · KDM 만료일 · 비고 · 기록 없는 영화만 삭제
-- 007 까지 실행한 프로젝트에 이어서 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (다시 실행해도 된다)

-- ===== 1. 영화 날짜 · KDM · 비고 =====
-- 상태는 따로 저장하지 않고 날짜에서 계산한다(오늘 = 한국 날짜):
--   last_day < 오늘   → 종영
--   opens_on > 오늘   → 차주개봉
--   last_day >= 오늘  → 차주종영
--   그 밖             → 상영중
-- 앱에서 차주개봉을 고르면 opens_on = 다음 수요일, 차주종영을 고르면 last_day = 다가오는 화요일이 채워진다(고칠 수 있음).
-- 그 날짜가 지나면 상태가 저절로 상영중·종영으로 바뀐다. 따로 돌아가는 예약 작업은 없다.
alter table movies
  add column if not exists opens_on       date,                      -- 개봉일. 오늘보다 뒤면 '차주개봉'
  add column if not exists last_day       date,                      -- 마지막 상영일. 이 날까지 상영하고 다음 날부터 '종영'
  add column if not exists kdm_expires_on date,                      -- KDM 만료일. 영화당 하나(버전마다 다르면 가장 빠른 날)
  add column if not exists note           text not null default '';  -- 비고

alter table movies drop constraint if exists movies_dates_check;
alter table movies add constraint movies_dates_check
  check (opens_on is null or last_day is null or last_day >= opens_on);

-- 예전 방식으로 '종영' 처리한 영화(is_active = false)는 어제를 마지막 상영일로 옮긴다.
update movies
   set last_day = (now() at time zone 'Asia/Seoul')::date - 1
 where is_active = false and last_day is null;
-- is_active 칸은 새 화면에서 읽지 않는다. 지금 배포돼 있는 앱이 아직 읽고 있어서 지우지 않고 남겨 둔다.
-- (새 앱도 저장할 때 종영이면 false, 아니면 true 로 같이 적어 둔다 → 이 파일을 다시 실행해도 되살린 영화가 다시 종영되지 않는다)

-- ===== 2. 일지 기록이 있는 영화는 지울 수 없게 =====
-- 영화 태그(log_entries.movie_ids)는 영화 id 목록이라 외래키를 걸 수 없다. 그래서 지우기 직전에 검사한다.
-- 화면에서도 막지만, 두 사람이 동시에 태그를 달고 지우는 경우까지 여기서 확실히 막는다.
create or replace function prevent_delete_tagged_movie() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from log_entries where movie_ids @> array[old.id]) then
    raise exception 'movie % is tagged in log entries', old.id
      using errcode = '23503';  -- foreign_key_violation (앱은 이 코드로 "기록이 있어 못 지움"을 알아챈다)
  end if;
  return old;
end $$;

drop trigger if exists trg_movies_delete_guard on movies;
create trigger trg_movies_delete_guard before delete on movies
  for each row execute function prevent_delete_tagged_movie();

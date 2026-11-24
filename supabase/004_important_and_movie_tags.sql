-- 교대일지 스키마 v1.4 — 중요 표시 · 영화 태그 여러 개
-- 003 까지 실행한 프로젝트에 이어서 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행)

-- ===== 1. 중요 표시 =====
-- is_important    : 지금 "중요"가 켜져 있는지. 켜져 있는 동안 등록일 이후의 모든 날짜 일지 맨 위에 계속 나온다.
-- important_until : 중요를 해제했을 때, 마지막으로 떠 있던 날짜. 그 날짜까지의 지난 일지에는 계속 보인다.
--                   (해제한 적이 없으면 null)
-- 그 날짜 X 의 일지에 보이는 조건:
--   entry_date = X  또는  ( entry_date < X  이고  ( is_important  또는  important_until >= X ) )
alter table log_entries
  add column is_important    boolean not null default false,
  add column important_until date;

create index idx_log_important on log_entries (entry_date) where is_important or important_until is not null;

-- ===== 2. 영화 태그 여러 개 =====
-- 한 항목에 영화 한 편(movie_id)이던 것을 여러 편(movie_ids, 영화 id 목록)으로 바꾼다.
-- 이미 달려 있던 태그는 목록의 첫 번째 값으로 옮긴다.
alter table log_entries
  add column movie_ids uuid[] not null default '{}';

update log_entries set movie_ids = array[movie_id] where movie_id is not null;

-- "이 영화가 들어 있는 항목"을 빠르게 찾기 위한 색인 (배열 안 검색용 GIN)
create index idx_log_movie_ids on log_entries using gin (movie_ids);

-- 옮기기가 끝났으니 예전 칸은 지운다 (이 칸에 걸려 있던 색인 idx_log_movie 도 함께 사라진다)
alter table log_entries drop column movie_id;

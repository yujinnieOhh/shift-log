-- 교대일지 스키마 v1.9 — 영화의 예전 is_active 칸 지우기
-- 008 까지 실행했고, 새 버전 앱(영화 상태를 날짜로 계산)이 배포된 뒤에 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (다시 실행해도 된다)
--
-- 008 에서 종영 여부를 last_day(마지막 상영일)로 옮겼다. is_active 는 그때 배포돼 있던 이전 버전 앱이 읽고 있어서 남겨 두었는데,
-- 2026-12-04 새 버전이 배포되어 더 이상 읽는 곳이 없다.
alter table movies drop column if exists is_active;

-- 교대일지 스키마 v2.1 (2026-12-09) — 냉난방 위치에 로비·복도 추가
-- 냉난방 가동 기록(aircon_events)의 위치 번호를 1~7(상영관)에서 1~9로 넓힌다. 8 = 로비, 9 = 복도.
-- 로비·복도는 온도를 기록하지 않으므로 temperature_records 는 그대로 1~7.
-- 이름(로비·복도)은 앱 코드(src/lib/db/temperature.ts 의 HVAC_UNITS)에서 붙인다.
--
-- 실행 순서: 이 SQL 을 먼저 실행해도 된다(옛 앱은 8·9번을 모르고 그냥 안 보여 줄 뿐).
--           반대로 새 앱이 먼저 배포되면 로비·복도를 켤 때 저장이 실패한다 → SQL 먼저, 그다음 배포.
-- SQL Editor 실행 역할: postgres

alter table aircon_events drop constraint if exists aircon_events_screen_no_check;
alter table aircon_events add constraint aircon_events_screen_no_check check (screen_no between 1 and 9);

-- 확인: 1~9 범위로 바뀌었는지
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'aircon_events_screen_no_check';

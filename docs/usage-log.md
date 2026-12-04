# 사용 로그 보는 법

시범운영 동안 "어떤 기능이 실제로 쓰였나"를 숫자로 보기 위한 기록이다. 별도 통계 화면은 없고, Supabase 대시보드의 SQL Editor 에서 아래 쿼리로 확인한다.

## 무엇을 남기나

| 이벤트 | 언제 | 함께 남기는 값(meta) |
|---|---|---|
| `entry_create` | 일지 항목 작성 | 글자 수, 직접 입력 카테고리인지, 상태를 넣었는지, 영화 태그 수, 며칠 뒤 날짜인지 |
| `schedule_create` | 미래 날짜로 예정 일정 등록 | 며칠 뒤인지 |
| `search` | 검색 결과 화면을 봄 | 검색어 길이, 결과 건수 |
| `movie_tag` | 영화 태그를 달거나 바꿈 | 태그 수, 작성 때인지 수정 때인지 |
| `category_change` | 항목 카테고리 바꾸기 | 없음 (어느 카테고리로 바꿨는지는 남기지 않는다) |
| `important_on` / `important_off` | 중요 표시 켜기 / 끄기 | 없음 |
| `entry_copy` / `entry_move` | 다른 날짜에도 쓰기 / 옮기기 | 며칠 차이인지 |
| `temp_fill` | 온도 줄을 직전 값으로 채움 | 시간대, 채운 칸 수 |
| `hvac_change` | 냉난방 가동 관 변경 | 켠 관 수, 끈 관 수, 시각을 고쳐 넣었는지, `via: "chip"` = 관 버튼으로 바로 바꿈(없으면 "가동 관 변경" 창) |
| `weekly_check` | 위클리 할 일 체크하기 / 풀기 | 체크했는지(`checked`), 며칠 지난 일지에서 했는지(`days_ago`, 0 = 오늘 일지) — 할 일 이름은 남기지 않는다 |
| `weekly_task_change` | 관리 화면에서 위클리 할 일 추가 · 수정 · 삭제 | 무엇을 했는지(`action`: create / update / delete / end — end 는 지난 일지에 남기려고 지우지 않고 끝낸 것, delete 는 오늘 만든 것을 바로 지운 것), 매주인지 매달인지(`monthly`) |
| `movie_change` | 영화 추가 · 수정 · 삭제, 여러 편 한꺼번에 바꾸기 (관리 화면 · 영화 상세) | 무엇을 했는지(`action`: create / update / delete / bulk_status / bulk_kdm), 바꾼 상태(`status`: upcoming / showing / ending / ended), 몇 편인지(`count`) — 영화 이름은 남기지 않는다 |
| `error` | 저장 실패 등 오류 | 어디서(where), 오류 문구(200자까지) |

모든 이벤트에 시각(`created_at`)과 화면 경로(`page`)가 함께 남는다.

## 남기지 않는 것

- 일지 글, 검색어, 영화 이름, 카테고리 이름 같은 **내용**
- **누가** 했는지 (매장 공유 계정이라 구분되지 않는다)

## 확인용 쿼리

```sql
-- 날짜별 · 이벤트별 횟수 (한국 시간 기준)
select (created_at at time zone 'Asia/Seoul')::date as day, event, count(*)
from usage_events
group by 1, 2
order by 1 desc, 3 desc;

-- 최근 오류 50건
select created_at at time zone 'Asia/Seoul' as at, page, meta->>'where' as place, meta->>'message' as message
from usage_events
where event = 'error'
order by created_at desc
limit 50;

-- 예정 일정을 며칠 앞까지 등록하는지
select (meta->>'days_ahead')::int as days_ahead, count(*)
from usage_events
where event = 'schedule_create'
group by 1 order by 1;

-- 시범운영 시작 전에 개발 중 쌓인 테스트 로그 비우기
-- delete from usage_events;
```

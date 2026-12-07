import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 사용 로그에 남기는 이벤트 이름.
 * 시범운영 2주 동안 "어떤 기능이 실제로 쓰였나"를 숫자로 보기 위한 최소한의 기록이다.
 */
export type UsageEvent =
  | "entry_create" // 일지 항목 작성
  | "schedule_create" // 미래 날짜로 예정 일정 등록
  | "search" // 검색
  | "movie_tag" // 영화 태그 달기·바꾸기
  | "category_change" // 항목 카테고리 바꾸기
  | "important_on" // 중요 표시 켜기
  | "important_off" // 중요 표시 끄기
  | "entry_copy" // 다른 날짜에도 쓰기
  | "entry_move" // 다른 날짜로 옮기기
  | "temp_fill" // 온도 줄을 직전 값으로 채우기
  | "hvac_change" // 냉난방 가동 관 변경
  | "weekly_check" // 위클리 할 일 체크하기·풀기
  | "weekly_task_change" // 관리 화면에서 위클리 할 일 추가·수정·삭제
  | "movie_change" // 영화 추가·수정·삭제·여러 편 한꺼번에 바꾸기(관리 화면·영화 상세)
  | "news_open" // 상단 바 [앱 소식] 열기 (meta: 그때 새 소식 수)
  | "error"; // 저장 실패 등 오류

/**
 * 사용 로그 한 건을 남긴다.
 *
 * 규칙
 * - 화면 동작을 절대 막지 않는다: 기다리지 않고 보내고, 실패해도 조용히 넘어간다(로그 때문에 일지가 멈추면 안 된다).
 * - 내용을 저장하지 않는다: 일지 글·검색어·영화 이름 같은 본문은 넣지 않고, 개수·길이·예/아니오 같은 숫자만 meta 에 넣는다.
 * - 누가 했는지는 저장하지 않는다(공유 계정이라 구분되지 않는다). 어느 화면에서 했는지(주소의 경로)만 남긴다.
 */
export function logEvent(
  supabase: SupabaseClient,
  event: UsageEvent,
  meta: Record<string, string | number | boolean | null> = {},
): void {
  const page = typeof window === "undefined" ? null : window.location.pathname;
  void supabase
    .from("usage_events")
    .insert({ event, page, meta })
    .then(
      () => {},
      () => {},
    );
}

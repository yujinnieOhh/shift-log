/** DB 행 타입. supabase/001_init.sql 과 1:1 로 맞춘다. 컬럼을 바꾸면 여기도 같이 바꿀 것. */

export type Status = "need" | "plan" | "done";

export const STATUS_LABEL: Record<Status, string> = {
  need: "필요",
  plan: "예정",
  done: "완료",
};

export type Category = {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

/**
 * 영화. 상태(차주개봉·상영중·차주종영·종영)는 저장하지 않고 날짜로 계산한다 → movieStatus() (lib/db/movies.ts).
 * (DB 에 예전 is_active 칸이 남아 있지만 화면에서는 읽지 않는다. 008 SQL 참고)
 */
export type Movie = {
  id: string;
  name: string;
  /** 개봉일 "YYYY-MM-DD". 오늘보다 뒤면 차주개봉. 모르면 null */
  opens_on: string | null;
  /** 마지막 상영일. 오늘이거나 뒤면 차주종영, 지났으면 종영. 종영 예정이 없으면 null */
  last_day: string | null;
  /** KDM 만료일. 영화당 하나(버전마다 다르면 가장 빠른 날). 모르면 null */
  kdm_expires_on: string | null;
  /** 비고 */
  note: string;
  created_at: string;
};

export type LogEntry = {
  id: string;
  entry_date: string; // "YYYY-MM-DD" (KST)
  category: string;
  content: string;
  status: Status | null;
  status_changed_at: string | null;
  /** 영화 태그(영화 id 목록). 없으면 빈 배열. 한 항목에 여러 편을 달 수 있다. */
  movie_ids: string[];
  /** 지금 "중요"인지. 중요인 동안 등록일 이후 모든 날짜 일지 맨 위에 계속 나온다. */
  is_important: boolean;
  /** 중요를 해제했을 때 마지막으로 떠 있던 날짜 "YYYY-MM-DD". 해제한 적 없으면 null. */
  important_until: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * 새 항목을 만들 때 앱이 보내는 값. 시각은 DB 가 채운다.
 * id 는 앱이 미리 만들어 보낼 수 있다(crypto.randomUUID). 같은 id 로 다시 보내면
 * 새 행이 생기지 않고 같은 행이 덮어써지므로, 저장 재시도 때 중복이 생기지 않는다.
 */
export type NewLogEntry = {
  id?: string;
  entry_date: string;
  category: string;
  content?: string;
  status?: Status | null;
  movie_ids?: string[];
  is_important?: boolean;
};

/**
 * 그 항목이 날짜 X 의 일지에 보이는지.
 * - 그 날짜에 쓴 항목이면 보인다.
 * - 그 전에 쓴 항목이라도 "중요"가 켜져 있거나, 해제했지만 X 까지는 떠 있었으면 보인다.
 */
export function isShownOn(entry: Pick<LogEntry, "entry_date" | "is_important" | "important_until">, date: string): boolean {
  if (entry.entry_date === date) return true;
  if (entry.entry_date > date) return false;
  return entry.is_important || (entry.important_until !== null && entry.important_until >= date);
}

/** 그 날짜 일지에서 "중요" 묶음에 들어가는 항목인지 (그날 중요 표시가 살아 있던 항목) */
export function isImportantOn(
  entry: Pick<LogEntry, "entry_date" | "is_important" | "important_until">,
  date: string,
): boolean {
  if (entry.entry_date > date) return false;
  return entry.is_important || (entry.important_until !== null && entry.important_until >= date);
}

export type Feedback = {
  id: string;
  content: string;
  page: string;
  user_agent: string | null;
  created_at: string;
};

export type UsageEvent = {
  id: string;
  event: string;
  page: string | null;
  meta: Record<string, unknown>;
  created_at: string;
};

/**
 * 그 항목이 날짜 X 일지의 "다가오는 일정"에 보이는지.
 * 조건은 entries.ts 의 listUpcoming 과 같다: X 보다 뒤 날짜의 항목이고, (X 에 등록했거나) (일정이 X 바로 다음 날).
 * @param createdDate 그 항목을 등록한 날짜 (KST "YYYY-MM-DD")
 * @param nextDate X 의 다음 날
 */
export function isUpcomingOn(
  entry: Pick<LogEntry, "entry_date">,
  createdDate: string,
  date: string,
  nextDate: string,
): boolean {
  if (entry.entry_date <= date) return false;
  return createdDate === date || entry.entry_date === nextDate;
}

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

export type Movie = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
};

export type LogEntry = {
  id: string;
  entry_date: string; // "YYYY-MM-DD" (KST)
  category: string;
  content: string;
  status: Status | null;
  status_changed_at: string | null;
  movie_id: string | null;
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
  movie_id?: string | null;
};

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

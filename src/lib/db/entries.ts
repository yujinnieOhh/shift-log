import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, kstDayRange } from "@/lib/date";
import type { LogEntry, NewLogEntry } from "./types";

/**
 * 일지 항목 조회·저장. 브라우저/서버 어느 쪽 클라이언트든 넘겨서 쓴다.
 * 모든 함수는 실패 시 throw 한다. 호출하는 쪽(자동 저장 등)이 잡아서 "저장 실패" 표시·재시도를 처리한다.
 */

/**
 * 특정 날짜의 일지에 보일 항목 (작성 순).
 * 그 날짜에 쓴 항목 + 그 전에 썼지만 그날 "중요"로 떠 있던 항목.
 * (조건은 types.ts 의 isShownOn 과 같은 내용을 DB 검색식으로 쓴 것이다.)
 */
export async function listEntriesByDate(
  supabase: SupabaseClient,
  date: string,
): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from("log_entries")
    .select("*")
    .or(`entry_date.eq.${date},and(entry_date.lt.${date},or(is_important.eq.true,important_until.gte.${date}))`)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as LogEntry[];
}

/**
 * 그 날짜(date) 일지에 보여 줄 "다가오는 일정".
 * 예정 일정(표시 날짜가 미래인 항목)은 매일 보여 주지 않고 딱 세 날의 일지에만 나온다.
 *   1) 등록한 날    → 그날 일지의 "다가오는 일정"에
 *   2) 일정 전날    → 그날 일지의 "다가오는 일정"에
 *   3) 일정 당일    → 그날 일지 본문에 (이건 listEntriesByDate 가 읽는다)
 * 여기서는 1)과 2)를 읽는다: date 보다 뒤 날짜의 항목 중, date 에 등록했거나 일정이 바로 다음 날인 것.
 * 예정 일정은 별도 테이블이 아니라 "표시 날짜가 미래인 일지 항목"이라서 같은 테이블을 조건만 바꿔 읽는다.
 */
export async function listUpcoming(supabase: SupabaseClient, date: string): Promise<LogEntry[]> {
  const { from, to } = kstDayRange(date);
  // 주소에 넣기 쉬운 표준 시각 문자열(UTC)로 바꾼다
  const dayStart = new Date(from).toISOString();
  const dayEnd = new Date(to).toISOString();
  const { data, error } = await supabase
    .from("log_entries")
    .select("*")
    .gt("entry_date", date)
    .or(`entry_date.eq.${addDays(date, 1)},and(created_at.gte.${dayStart},created_at.lt.${dayEnd})`)
    .order("entry_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as LogEntry[];
}

/**
 * 새 항목 저장. DB 가 채운 시각이 포함된 행을 돌려준다.
 * insert 가 아니라 upsert(id 기준)라서, 응답을 못 받은 채 같은 id 로 재시도해도 행이 하나만 남는다.
 */
export async function createEntry(
  supabase: SupabaseClient,
  entry: NewLogEntry,
): Promise<LogEntry> {
  const { data, error } = await supabase
    .from("log_entries")
    .upsert(entry, { onConflict: "id" })
    .select()
    .single();
  if (error) throw error;
  return data as LogEntry;
}

/**
 * 항목 일부 수정. 바꾸려는 칸만 보낸다(예: 내용만, 상태만).
 * 칸 단위로 보내기 때문에 내용 저장과 상태 변경이 겹쳐도 서로의 값을 덮어쓰지 않는다.
 * updated_at 은 DB 트리거가 갱신한다.
 */
export async function updateEntry(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<
    Pick<LogEntry, "content" | "category" | "status" | "entry_date" | "movie_ids" | "is_important" | "important_until">
  >,
): Promise<LogEntry> {
  const { data, error } = await supabase
    .from("log_entries")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as LogEntry;
}

/** 항목 삭제. 되돌릴 수 없으므로 화면에서 반드시 확인을 받은 뒤 호출한다. */
export async function deleteEntry(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("log_entries").delete().eq("id", id);
  if (error) throw error;
}

/**
 * 영화별 모아보기: 그 영화 태그가 달린 항목을 날짜순(오래된 것부터)으로.
 * "25일 확인필요 → 26일 확인완료" 같은 흐름이 위에서 아래로 읽힌다.
 */
export async function listEntriesByMovie(supabase: SupabaseClient, movieId: string): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from("log_entries")
    .select("*")
    .contains("movie_ids", [movieId])
    .order("entry_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as LogEntry[];
}

/** 검색 결과로 한 번에 가져오는 최대 건수 */
export const SEARCH_LIMIT = 200;

/**
 * 전체 날짜 텍스트 검색. 내용에 검색어가 들어 있는 항목을 최근 날짜부터 돌려준다.
 * 한글은 "단어 단위" 검색이 잘 안 맞아서, 글자가 그대로 들어 있는지 보는 부분 일치(ILIKE)로 찾는다.
 * (DB 의 pg_trgm 색인이 이 부분 일치를 빠르게 해 준다.)
 */
export async function searchEntries(supabase: SupabaseClient, query: string): Promise<LogEntry[]> {
  // %, _ 는 LIKE 에서 "아무 글자"를 뜻하는 특수 문자라, 사용자가 친 그대로 찾도록 앞에 \ 를 붙여 무력화한다.
  const literal = query.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const { data, error } = await supabase
    .from("log_entries")
    .select("*")
    .ilike("content", `%${literal}%`)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(SEARCH_LIMIT);
  if (error) throw error;
  return data as LogEntry[];
}

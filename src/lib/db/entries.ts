import type { SupabaseClient } from "@supabase/supabase-js";
import type { LogEntry, NewLogEntry } from "./types";

/**
 * 일지 항목 조회·저장. 브라우저/서버 어느 쪽 클라이언트든 넘겨서 쓴다.
 * 모든 함수는 실패 시 throw 한다. 호출하는 쪽(자동 저장 등)이 잡아서 "저장 실패" 표시·재시도를 처리한다.
 */

/** 특정 날짜의 일지 (작성 순). */
export async function listEntriesByDate(
  supabase: SupabaseClient,
  date: string,
): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from("log_entries")
    .select("*")
    .eq("entry_date", date)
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

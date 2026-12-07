import type { SupabaseClient } from "@supabase/supabase-js";
import type { Feedback } from "./types";

/**
 * 피드백 한 건 저장.
 * 저장하는 것: 적은 내용, 어느 화면에서 보냈는지(주소), 브라우저 정보. 시각은 DB 가 자동으로 찍는다.
 * 누가 보냈는지는 저장하지 않는다(매장 공유 계정이라 구분할 수도 없다).
 * id 를 앱이 미리 정해 보내므로, 응답을 못 받아 다시 보내도 같은 피드백이 두 번 쌓이지 않는다.
 */
export async function addFeedback(
  supabase: SupabaseClient,
  feedback: { id: string; content: string; page: string; user_agent: string | null },
): Promise<void> {
  // 매장 계정은 피드백을 읽을 수 없어서(SQL 010) 저장한 행을 돌려받지 않는다.
  // 같은 id 가 이미 있으면 건너뛴다(ON CONFLICT DO NOTHING) → 다시 보내도 한 건만 남고, 읽기 권한도 필요 없다.
  const { error } = await supabase.from("feedback").upsert(feedback, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}

/** 받은 피드백 전부, 최근 것부터 (어드민만 읽을 수 있다) */
export async function listFeedback(supabase: SupabaseClient): Promise<Feedback[]> {
  const { data, error } = await supabase.from("feedback").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data as Feedback[];
}

/** 피드백 한 건 지우기 (확인을 마친 것 정리용) */
export async function deleteFeedback(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("feedback").delete().eq("id", id);
  if (error) throw error;
}

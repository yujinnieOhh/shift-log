import type { SupabaseClient } from "@supabase/supabase-js";

export type Role = "admin" | "store";

/**
 * 지금 로그인한 계정의 역할. 명단(members)에서 자기 줄만 읽을 수 있다(RLS "member read own").
 * role 칸이 아직 없거나(SQL 010 실행 전) 읽지 못하면 매장 계정으로 본다 — 어드민 화면은 안전한 쪽으로 닫힌다.
 * 화면 이동만 정한다. 실제 데이터 차단은 DB 규칙(is_admin)이 한다.
 */
export async function getMyRole(supabase: SupabaseClient): Promise<Role> {
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return "store";
  const { data, error } = await supabase.from("members").select("role").eq("user_id", uid).maybeSingle();
  if (error || !data) return "store";
  return data.role === "admin" ? "admin" : "store";
}

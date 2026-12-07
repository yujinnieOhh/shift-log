import type { SupabaseClient } from "@supabase/supabase-js";
import type { NewsItem, NewsKind } from "@/lib/news";

/**
 * 앱 소식(app_news) 읽기·쓰기. 쓰기는 DB 규칙(RLS)상 어드민 계정만 된다.
 * 테이블이 아직 없으면(SQL 010 실행 전) 읽기는 빈 목록으로 넘어간다 — 앱이 멈추지 않게.
 */

/** 매장 화면용: 내리지 않은 글, 최근 것부터 */
export async function listVisibleNews(supabase: SupabaseClient): Promise<NewsItem[]> {
  const { data, error } = await supabase
    .from("app_news")
    .select("*")
    .eq("is_hidden", false)
    .order("posted_at", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return [];
  return data as NewsItem[];
}

/** 어드민용: 내린 글까지 전부, 최근 것부터 */
export async function listAllNews(supabase: SupabaseClient): Promise<NewsItem[]> {
  const { data, error } = await supabase
    .from("app_news")
    .select("*")
    .order("posted_at", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as NewsItem[];
}

export type NewsInput = { kind: NewsKind; title: string; body: string };

/** 새 글 등록. 등록 시각은 DB 가 분 단위로 찍는다. */
export async function addNews(supabase: SupabaseClient, input: NewsInput): Promise<NewsItem> {
  const { data, error } = await supabase.from("app_news").insert(input).select().single();
  if (error) throw error;
  return data as NewsItem;
}

/** 글 고치기. 등록 시각은 그대로, 고친 시각만 남긴다. */
export async function updateNews(supabase: SupabaseClient, id: string, input: NewsInput): Promise<NewsItem> {
  const { data, error } = await supabase
    .from("app_news")
    .update({ ...input, edited_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as NewsItem;
}

/** 내리기(true) / 다시 올리기(false) */
export async function setNewsHidden(supabase: SupabaseClient, id: string, hidden: boolean): Promise<NewsItem> {
  const { data, error } = await supabase.from("app_news").update({ is_hidden: hidden }).eq("id", id).select().single();
  if (error) throw error;
  return data as NewsItem;
}

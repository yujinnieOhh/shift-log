import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category } from "./types";

/** 상단 카테고리 버튼 목록 (사용 중인 것만, 정해진 순서대로). */
export async function listCategories(supabase: SupabaseClient): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data as Category[];
}

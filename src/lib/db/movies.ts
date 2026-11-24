import type { SupabaseClient } from "@supabase/supabase-js";
import type { Movie } from "./types";

/** 영화 이름 비교용: 띄어쓰기·대소문자 차이를 무시한다. "암살자 들" 과 "암살자들" 을 같은 영화로 본다. */
export const movieKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** 저장용 이름 정리: 앞뒤 공백 제거, 중간의 연속 공백은 한 칸으로. */
export const cleanMovieName = (name: string) => name.trim().replace(/\s+/g, " ");

/** 영화 목록 전체. 상영 중이 먼저, 그 안에서는 이름순. */
export async function listMovies(supabase: SupabaseClient): Promise<Movie[]> {
  const { data, error } = await supabase
    .from("movies")
    .select("*")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw error;
  return data as Movie[];
}

/**
 * 새 영화 추가. 같은 이름이 이미 있으면(다른 사람이 방금 추가했거나 종영 목록에 있는 경우)
 * 새로 만들지 않고 그 영화를 돌려준다. → 같은 영화가 두 번 등록되지 않는다.
 */
export async function createMovie(supabase: SupabaseClient, rawName: string): Promise<Movie> {
  const name = cleanMovieName(rawName);
  const { data, error } = await supabase.from("movies").insert({ name }).select().single();
  if (!error) return data as Movie;

  // 23505 = 이름 중복(unique) 위반
  if (error.code === "23505") {
    const existing = await supabase.from("movies").select("*").eq("name", name).single();
    if (!existing.error) return existing.data as Movie;
  }
  throw error;
}

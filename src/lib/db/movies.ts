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

/** 영화 한 편. 없으면 null. */
export async function getMovie(supabase: SupabaseClient, id: string): Promise<Movie | null> {
  const { data, error } = await supabase.from("movies").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Movie | null;
}

/** 상영 중 ↔ 종영 바꾸기. 종영해도 영화와 그 기록은 지워지지 않고 목록에서 접힐 뿐이다. */
export async function setMovieActive(supabase: SupabaseClient, id: string, isActive: boolean): Promise<Movie> {
  const { data, error } = await supabase.from("movies").update({ is_active: isActive }).eq("id", id).select().single();
  if (error) throw error;
  return data as Movie;
}

export type MovieStats = {
  /** 이 영화 태그가 달린 항목 수 */
  total: number;
  /** 그중 아직 "필요" 상태인 항목 수 (미해결) */
  need: number;
  /** 가장 최근 항목의 날짜 "YYYY-MM-DD" */
  lastDate: string | null;
};

/**
 * 영화별 기록 수·미해결 수.
 * 영화 태그가 달린 항목의 (영화, 상태, 날짜)만 가져와 앱에서 센다.
 * 별도 집계 테이블을 두지 않으므로 항목의 상태를 바꾸면 이 숫자도 항상 그대로 따라온다.
 */
export async function listMovieStats(supabase: SupabaseClient): Promise<Record<string, MovieStats>> {
  const { data, error } = await supabase
    .from("log_entries")
    .select("movie_ids, status, entry_date")
    .neq("movie_ids", "{}");
  if (error) throw error;

  const stats: Record<string, MovieStats> = {};
  for (const row of data as { movie_ids: string[]; status: string | null; entry_date: string }[]) {
    // 한 항목에 영화가 여러 편 달려 있으면 그 영화들 각각에 한 건씩 센다
    for (const movieId of row.movie_ids) {
      const s = (stats[movieId] ??= { total: 0, need: 0, lastDate: null });
      s.total += 1;
      if (row.status === "need") s.need += 1;
      if (!s.lastDate || row.entry_date > s.lastDate) s.lastDate = row.entry_date;
    }
  }
  return stats;
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, diffDays, weekdayOf } from "@/lib/date";
import type { Movie } from "./types";

/** 영화 이름 비교용: 띄어쓰기·대소문자 차이를 무시한다. "암살자 들" 과 "암살자들" 을 같은 영화로 본다. */
export const movieKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** 저장용 이름 정리: 앞뒤 공백 제거, 중간의 연속 공백은 한 칸으로. */
export const cleanMovieName = (name: string) => name.trim().replace(/\s+/g, " ");

// ===== 상태 =====

/** 영화 상태. 저장하지 않고 날짜(개봉일·마지막 상영일)와 오늘로 계산한다. */
export type MovieStatus = "upcoming" | "showing" | "ending" | "ended";

/** 고르는 버튼 순서 = 영화의 일생 순서 */
export const MOVIE_STATUS_ORDER: MovieStatus[] = ["upcoming", "showing", "ending", "ended"];

export const MOVIE_STATUS_LABEL: Record<MovieStatus, string> = {
  upcoming: "차주개봉",
  showing: "상영중",
  ending: "차주종영",
  ended: "종영",
};

/**
 * 오늘 기준 상태.
 * - 마지막 상영일이 지났으면 종영
 * - 개봉일이 아직 안 왔으면 차주개봉
 * - 마지막 상영일이 정해져 있으면(오늘이거나 뒤) 차주종영
 * - 그 밖은 상영중
 */
export function movieStatus(m: Pick<Movie, "opens_on" | "last_day">, today: string): MovieStatus {
  if (m.last_day && m.last_day < today) return "ended";
  if (m.opens_on && m.opens_on > today) return "upcoming";
  if (m.last_day) return "ending";
  return "showing";
}

/**
 * 다음 극장 주의 첫날 = 다음 수요일. 극장의 한 주는 수요일~화요일이다.
 * 오늘이 수요일이면 이번 주가 오늘 막 시작했으므로 일주일 뒤 수요일.
 */
export function nextWeekStart(today: string): string {
  const n = (3 - weekdayOf(today) + 7) % 7 || 7;
  return addDays(today, n);
}

/** 이번 극장 주의 마지막 날 = 다가오는 화요일(오늘이 화요일이면 오늘). 차주종영의 기본 마지막 상영일. */
export const thisWeekEnd = (today: string) => addDays(nextWeekStart(today), -1);

export type MovieDates = Pick<Movie, "opens_on" | "last_day">;

/**
 * 상태를 고르면 저장할 날짜를 정한다. 이미 그 상태에 맞는 날짜가 있으면 그대로 두고, 없을 때만 기본값을 채운다.
 * - 차주개봉: 개봉일 = 다음 수요일
 * - 상영중:   개봉일·마지막 상영일을 비운다(지난 개봉일은 기록으로 남긴다)
 * - 차주종영: 마지막 상영일 = 다가오는 화요일
 * - 종영:     마지막 상영일 = 어제
 */
export function datesForStatus(current: MovieDates, status: MovieStatus, today: string): MovieDates {
  const pastOpen = current.opens_on && current.opens_on <= today ? current.opens_on : null;
  let next: MovieDates;
  switch (status) {
    case "upcoming":
      next = { opens_on: current.opens_on && current.opens_on > today ? current.opens_on : nextWeekStart(today), last_day: null };
      break;
    case "showing":
      next = { opens_on: pastOpen, last_day: null };
      break;
    case "ending":
      next = { opens_on: pastOpen, last_day: current.last_day && current.last_day >= today ? current.last_day : thisWeekEnd(today) };
      break;
    case "ended":
      next = { opens_on: pastOpen, last_day: current.last_day && current.last_day < today ? current.last_day : addDays(today, -1) };
      break;
  }
  // 마지막 상영일이 개봉일보다 앞이면 안 된다(DB 도 막는다). 개봉일 쪽을 비운다.
  if (next.opens_on && next.last_day && next.opens_on > next.last_day) next.opens_on = null;
  return next;
}

/**
 * 고른 상태와 날짜가 맞는지. 맞지 않으면 안내 문구, 맞으면 null.
 * (예: 차주종영인데 마지막 상영일이 어제면, 저장하는 순간 종영이 되어 버린다)
 */
export function checkDates(status: MovieStatus, dates: MovieDates, today: string): string | null {
  switch (status) {
    case "upcoming":
      if (!dates.opens_on) return "개봉일을 골라 주세요.";
      if (dates.opens_on <= today) return "개봉일은 내일 이후로 골라 주세요. 오늘 이미 개봉했다면 ‘상영중’입니다.";
      return null;
    case "ending":
      if (!dates.last_day) return "마지막 상영일을 골라 주세요.";
      if (dates.last_day < today) return "마지막 상영일은 오늘이나 그 뒤로 골라 주세요. 이미 지났다면 ‘종영’입니다.";
      return null;
    case "ended":
      if (!dates.last_day) return "마지막 상영일을 골라 주세요.";
      if (dates.last_day >= today) return "마지막 상영일은 어제나 그 전으로 골라 주세요. 오늘까지 상영하면 ‘차주종영’입니다.";
      return null;
    case "showing":
      return null;
  }
}

/** 목록 순서: 상영중(차주종영이 맨 위, 끝나는 날 순) → 차주개봉(개봉일 순) → 종영(최근에 끝난 것부터). 같으면 이름순. */
export function compareMovies(today: string) {
  const rank: Record<MovieStatus, number> = { ending: 0, showing: 1, upcoming: 2, ended: 3 };
  return (a: Movie, b: Movie) => {
    const sa = movieStatus(a, today);
    const sb = movieStatus(b, today);
    if (sa !== sb) return rank[sa] - rank[sb];
    if (sa === "ending") return a.last_day!.localeCompare(b.last_day!) || a.name.localeCompare(b.name, "ko");
    if (sa === "upcoming") return a.opens_on!.localeCompare(b.opens_on!) || a.name.localeCompare(b.name, "ko");
    if (sa === "ended") return b.last_day!.localeCompare(a.last_day!) || a.name.localeCompare(b.name, "ko");
    return a.name.localeCompare(b.name, "ko");
  };
}

// ===== KDM =====

/** KDM 만료를 일지 '다가오는 일정'에 띄우기 시작하는 날(만료 며칠 전부터) */
export const KDM_ALERT_DAYS = 7;

/** KDM 만료까지 남은 날: "D-3", "오늘 만료", "만료됨". 만료일이 없으면 null */
export function kdmLeft(kdm: string | null, today: string): { days: number; text: string } | null {
  if (!kdm) return null;
  const days = diffDays(today, kdm);
  return { days, text: days < 0 ? "만료됨" : days === 0 ? "오늘 만료" : `D-${days}` };
}

/**
 * KDM 을 챙겨야 하는 영화인지: 종영이 아니고, 만료까지 KDM_ALERT_DAYS 일 이하(지난 것 포함).
 * 마지막 상영일이 만료일보다 앞이면(상영이 먼저 끝나면) 챙길 필요가 없다.
 */
export function needsKdmAlert(m: Movie, today: string): boolean {
  const left = kdmLeft(m.kdm_expires_on, today);
  if (!left || left.days > KDM_ALERT_DAYS) return false;
  if (movieStatus(m, today) === "ended") return false;
  if (m.last_day && m.kdm_expires_on! > m.last_day) return false;
  return true;
}

/** 일지 '다가오는 일정'에 띄울 영화 알림: 차주종영 · KDM 만료 임박. 날짜가 이른 것부터. */
export type MovieNotice = { movie: Movie; kind: "ending" | "kdm"; date: string };

export function movieNotices(movies: Movie[], today: string): MovieNotice[] {
  const notices: MovieNotice[] = [];
  for (const m of movies) {
    if (movieStatus(m, today) === "ending") notices.push({ movie: m, kind: "ending", date: m.last_day! });
    if (needsKdmAlert(m, today)) notices.push({ movie: m, kind: "kdm", date: m.kdm_expires_on! });
  }
  return notices.sort((a, b) => a.date.localeCompare(b.date) || a.movie.name.localeCompare(b.movie.name, "ko"));
}

// ===== 읽기 · 쓰기 =====

/** 영화 목록 전체(이름순). 상태별 순서는 화면에서 compareMovies 로 정한다(상태가 오늘 날짜에 따라 바뀌므로). */
export async function listMovies(supabase: SupabaseClient): Promise<Movie[]> {
  const { data, error } = await supabase.from("movies").select("*").order("name", { ascending: true });
  if (error) throw error;
  return data as Movie[];
}

/** 관리 화면에서 고칠 수 있는 칸 */
export type MovieInput = Pick<Movie, "name" | "opens_on" | "last_day" | "kdm_expires_on" | "note">;

/**
 * 예전 is_active 칸도 같이 적는다(종영이면 false). 지금 배포된 이전 버전 앱이 아직 이 칸을 읽고,
 * 008 SQL 을 다시 실행해도 되살린 영화가 다시 종영되지 않게 하려는 것. (이전 버전이 사라지면 지워도 된다)
 */
const withLegacy = <T extends Partial<MovieDates>>(patch: T, today: string) =>
  "last_day" in patch ? { ...patch, is_active: !(patch.last_day && patch.last_day < today) } : patch;

/**
 * 새 영화 추가. 같은 이름이 이미 있으면(다른 사람이 방금 추가했거나 종영 목록에 있는 경우)
 * 새로 만들지 않고 그 영화를 돌려준다. → 같은 영화가 두 번 등록되지 않는다.
 * 일지의 영화 태그 창에서 만들면 이름만 들어간다(= 상영중).
 */
export async function createMovie(
  supabase: SupabaseClient,
  rawName: string,
  extra: Partial<Omit<MovieInput, "name">> = {},
  today?: string,
): Promise<Movie> {
  const name = cleanMovieName(rawName);
  const row = today ? withLegacy({ ...extra, name }, today) : { ...extra, name };
  const { data, error } = await supabase.from("movies").insert(row).select().single();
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

/** 영화 고치기(이름·날짜·KDM·비고 중 바꾼 칸만). 이름이 다른 영화와 겹치면 23505 오류. */
export async function updateMovie(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<MovieInput>,
  today: string,
): Promise<Movie> {
  const row = patch.name === undefined ? patch : { ...patch, name: cleanMovieName(patch.name) };
  const { data, error } = await supabase.from("movies").update(withLegacy(row, today)).eq("id", id).select().single();
  if (error) throw error;
  return data as Movie;
}

/** 여러 편의 KDM 만료일을 한 번에 같은 날짜로. */
export async function setKdmForMovies(supabase: SupabaseClient, ids: string[], kdm: string | null): Promise<Movie[]> {
  const { data, error } = await supabase.from("movies").update({ kdm_expires_on: kdm }).in("id", ids).select();
  if (error) throw error;
  return data as Movie[];
}

/**
 * 영화 지우기. 일지 기록에 이 영화 태그가 있으면 DB 가 거절한다(23503) → "tagged" 를 돌려준다.
 * 기록이 있는 영화는 지우지 말고 종영으로 둔다(기록과 영화의 연결이 끊기지 않게).
 */
export async function deleteMovie(supabase: SupabaseClient, id: string): Promise<"deleted" | "tagged"> {
  const { error } = await supabase.from("movies").delete().eq("id", id);
  if (!error) return "deleted";
  if (error.code === "23503") return "tagged";
  throw error;
}

export type MovieStats = {
  /** 이 영화 태그가 달린 항목 수 */
  total: number;
  /** 그중 아직 "필요" 상태인 항목 수 (미해결) */
  need: number;
};

/**
 * 영화별 기록 수·미해결 수.
 * 영화 태그가 달린 항목의 (영화, 상태)만 가져와 앱에서 센다.
 * 별도 집계 테이블을 두지 않으므로 항목의 상태를 바꾸면 이 숫자도 항상 그대로 따라온다.
 */
export async function listMovieStats(supabase: SupabaseClient): Promise<Record<string, MovieStats>> {
  const { data, error } = await supabase
    .from("log_entries")
    .select("movie_ids, status")
    .neq("movie_ids", "{}");
  if (error) throw error;

  const stats: Record<string, MovieStats> = {};
  for (const row of data as { movie_ids: string[]; status: string | null }[]) {
    // 한 항목에 영화가 여러 편 달려 있으면 그 영화들 각각에 한 건씩 센다
    for (const movieId of row.movie_ids) {
      const s = (stats[movieId] ??= { total: 0, need: 0 });
      s.total += 1;
      if (row.status === "need") s.need += 1;
    }
  }
  return stats;
}

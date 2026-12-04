import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { compareMovies, listMovies, listMovieStats, movieStatus, type MovieStats } from "@/lib/db/movies";
import { today } from "@/lib/date";
import type { Movie } from "@/lib/db/types";
import { KdmChip, MovieNoteHint, MovieStatusChip } from "@/components/movie/MovieBadges";
import { RefreshOnShow } from "@/components/RefreshOnShow";
import { errorMessage } from "@/lib/errors";

const NONE: MovieStats = { total: 0, need: 0 };

// 비고 말풍선이 목록 밖으로 나와도 잘리지 않게 목록에 overflow-hidden 을 쓰지 않는다.
// 대신 첫 줄·마지막 줄의 모서리를 목록 테두리에 맞춰 둥글린다(줄 링크는 rounded-[inherit] 로 따라감).
const LIST = "rounded-md border border-border [&>li:first-child]:rounded-t-md [&>li:last-child]:rounded-b-md";

function MovieRow({ movie, stats, todayStr }: { movie: Movie; stats: MovieStats; todayStr: string }) {
  return (
    <li className="odd:bg-surface even:bg-surface-2">
      <Link
        href={`/movies/${movie.id}`}
        className="group/row flex items-center gap-3 rounded-[inherit] px-3 py-2.5 hover:bg-plan-bg focus-visible:bg-plan-bg"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold break-keep">{movie.name}</span>
          <MovieNoteHint note={movie.note ?? ""} />
          {/* 상영중 칸의 차주종영은 "차주종영 · 12/8 (화)까지", 차주개봉 칸은 "12/9 (수) 개봉" 만 */}
          {movieStatus(movie, todayStr) === "ending" ? (
            <MovieStatusChip movie={movie} today={todayStr} />
          ) : (
            <MovieStatusChip movie={movie} today={todayStr} hideLabel />
          )}
          <KdmChip kdm={movie.kdm_expires_on} today={todayStr} alertOnly quiet={movieStatus(movie, todayStr) === "ended"} />
        </span>
        {stats.need > 0 && (
          <span className="shrink-0 rounded-pill border border-need-bd bg-need-bg px-2 py-0.5 text-label font-semibold text-need-t">
            미해결 <span className="num">{stats.need}</span>
          </span>
        )}
        <span className="w-20 shrink-0 text-right text-label text-text-2">
          기록 <span className="num">{stats.total}</span>건
        </span>
      </Link>
    </li>
  );
}

/**
 * 영화 목록. 상영중(차주종영이 맨 위) → 차주개봉 → 종영(접힘) 순서.
 * 영화마다 "미해결(필요 상태) 개수"를 보여 줘서 어느 영화에 챙길 일이 남았는지 한눈에 본다.
 * 영화 추가·수정·삭제와 상태·KDM 관리는 관리 화면에서 한다(여기는 보는 곳).
 */
export default async function MoviesPage() {
  const supabase = await createClient();
  const todayStr = today();

  let movies: Movie[] = [];
  let stats: Record<string, MovieStats> = {};
  let loadError: string | null = null;
  try {
    [movies, stats] = await Promise.all([listMovies(supabase), listMovieStats(supabase)]);
  } catch (e) {
    loadError = errorMessage(e);
  }

  const sorted = [...movies].sort(compareMovies(todayStr));
  const showing = sorted.filter((m) => ["ending", "showing"].includes(movieStatus(m, todayStr)));
  const upcoming = sorted.filter((m) => movieStatus(m, todayStr) === "upcoming");
  const ended = sorted.filter((m) => movieStatus(m, todayStr) === "ended");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <RefreshOnShow />
      <h1 className="text-title font-bold">영화</h1>
      <p className="-mt-2 text-text-2">
        일지 항목에 영화 태그를 달면 여기에 영화별로 모입니다. 영화를 누르면 그 영화의 기록을 날짜순으로 봅니다.
        영화 추가·수정과 상태·KDM 관리는{" "}
        <Link href="/manage#movies-manage-title" className="font-medium text-text underline hover:text-text-2">
          관리
        </Link>
        에서 합니다.
      </p>

      {loadError ? (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          영화 목록을 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        <>
          <section aria-labelledby="showing-title" className="flex flex-col gap-2">
            <h2 id="showing-title" className="flex items-baseline gap-2 font-bold">
              상영중 <span className="num text-label font-semibold text-text-3">{showing.length}편</span>
            </h2>
            {showing.length === 0 ? (
              <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
                상영중인 영화가 없습니다. 관리에서 영화를 추가하세요.
              </p>
            ) : (
              <ul className={LIST}>
                {showing.map((m) => (
                  <MovieRow key={m.id} movie={m} stats={stats[m.id] ?? NONE} todayStr={todayStr} />
                ))}
              </ul>
            )}
          </section>

          {upcoming.length > 0 && (
            <section aria-labelledby="upcoming-movies-title" className="flex flex-col gap-2">
              <h2 id="upcoming-movies-title" className="flex items-baseline gap-2 font-bold">
                차주개봉 <span className="num text-label font-semibold text-text-3">{upcoming.length}편</span>
              </h2>
              <ul className={LIST}>
                {upcoming.map((m) => (
                  <MovieRow key={m.id} movie={m} stats={stats[m.id] ?? NONE} todayStr={todayStr} />
                ))}
              </ul>
            </section>
          )}

          {ended.length > 0 && (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-baseline gap-2 rounded-md px-1 py-1 font-bold hover:bg-surface-2">
                <span aria-hidden="true" className="text-text-3 group-open:rotate-90">
                  ▸
                </span>
                종영 <span className="num text-label font-semibold text-text-3">{ended.length}편</span>
                <span className="text-label font-normal text-text-3">기록은 그대로 남아 있습니다</span>
              </summary>
              <ul className={`mt-2 ${LIST}`}>
                {ended.map((m) => (
                  <MovieRow key={m.id} movie={m} stats={stats[m.id] ?? NONE} todayStr={todayStr} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </main>
  );
}

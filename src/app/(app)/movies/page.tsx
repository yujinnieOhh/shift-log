import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listMovies, listMovieStats, type MovieStats } from "@/lib/db/movies";
import { formatShortDate, today } from "@/lib/date";
import type { Movie } from "@/lib/db/types";
import { AddMovieForm } from "@/components/movie/AddMovieForm";
import { RefreshOnShow } from "@/components/RefreshOnShow";
import { errorMessage } from "@/lib/errors";

const NONE: MovieStats = { total: 0, need: 0, lastDate: null };

function MovieRow({ movie, stats, todayStr }: { movie: Movie; stats: MovieStats; todayStr: string }) {
  return (
    <li className="odd:bg-surface even:bg-surface-2">
      <Link href={`/movies/${movie.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-plan-bg focus-visible:bg-plan-bg">
        <span className="min-w-0 flex-1 font-semibold">{movie.name}</span>
        {stats.need > 0 && (
          <span className="shrink-0 rounded-pill border border-need-bd bg-need-bg px-2 py-0.5 text-label font-semibold text-need-t">
            미해결 <span className="num">{stats.need}</span>
          </span>
        )}
        <span className="w-20 shrink-0 text-right text-label text-text-2">
          기록 <span className="num">{stats.total}</span>건
        </span>
        <span className="num w-24 shrink-0 text-right text-meta text-text-3">
          {stats.lastDate ? formatShortDate(stats.lastDate, todayStr) : "—"}
        </span>
      </Link>
    </li>
  );
}

/**
 * 영화 목록. 상영 중이 위, 종영은 접힌 채 아래.
 * 영화마다 "미해결(필요 상태) 개수"를 보여 줘서 어느 영화에 챙길 일이 남았는지 한눈에 본다.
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

  const active = movies.filter((m) => m.is_active);
  const ended = movies.filter((m) => !m.is_active);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <RefreshOnShow />
      <h1 className="font-point text-title">영화</h1>
      <p className="-mt-2 text-text-2">
        일지 항목에 영화 태그를 달면 여기에 영화별로 모입니다. 영화를 누르면 그 영화의 기록을 날짜순으로 봅니다.
      </p>

      {loadError ? (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          영화 목록을 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        <>
          <AddMovieForm movies={movies} />

          <section aria-labelledby="active-title" className="flex flex-col gap-2">
            <h2 id="active-title" className="flex items-baseline gap-2 font-bold">
              상영 중 <span className="num text-label font-semibold text-text-3">{active.length}편</span>
            </h2>
            {active.length === 0 ? (
              <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
                상영 중인 영화가 없습니다. 위에서 영화를 추가하세요.
              </p>
            ) : (
              <ul className="overflow-hidden rounded-md border border-border">
                {active.map((m) => (
                  <MovieRow key={m.id} movie={m} stats={stats[m.id] ?? NONE} todayStr={todayStr} />
                ))}
              </ul>
            )}
          </section>

          {ended.length > 0 && (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-baseline gap-2 rounded-md px-1 py-1 font-bold hover:bg-surface-2">
                <span aria-hidden="true" className="text-text-3 group-open:rotate-90">
                  ▸
                </span>
                종영 <span className="num text-label font-semibold text-text-3">{ended.length}편</span>
                <span className="text-label font-normal text-text-3">기록은 그대로 남아 있습니다</span>
              </summary>
              <ul className="mt-2 overflow-hidden rounded-md border border-border">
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

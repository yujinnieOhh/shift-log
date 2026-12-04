import { createClient } from "@/lib/supabase/server";
import { listWeeklyTasks, type WeeklyTask } from "@/lib/db/weekly";
import { listMovies, listMovieStats, type MovieStats } from "@/lib/db/movies";
import type { Movie } from "@/lib/db/types";
import { today } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import { WeeklyTaskManager } from "@/components/manage/WeeklyTaskManager";
import { MovieManager } from "@/components/manage/MovieManager";

/**
 * 관리 화면. 매장에서 쓰는 목록을 직접 고치는 곳이다.
 * - 영화: 추가·수정·삭제, 상태(차주개봉·상영중·차주종영·종영)와 KDM 만료일. 여러 편을 골라 한꺼번에 바꿀 수 있다.
 * - 위클리 할 일
 * 일지 내보내기·인쇄 같은 기능도 앞으로 여기에 모은다.
 */
export default async function ManagePage() {
  const supabase = await createClient();
  const todayStr = today();

  let tasks: WeeklyTask[] = [];
  let weeklyError: string | null = null;
  let movies: Movie[] = [];
  let stats: Record<string, MovieStats> = {};
  let movieError: string | null = null;
  await Promise.all([
    // 삭제해서 끝난 할 일(ends_on 이 있음)은 지난 일지 기록용으로만 남아 있으므로 여기서는 뺀다.
    listWeeklyTasks(supabase).then(
      (all) => {
        tasks = all.filter((t) => t.ends_on === null);
      },
      (e) => {
        weeklyError = errorMessage(e);
      },
    ),
    Promise.all([listMovies(supabase), listMovieStats(supabase)]).then(
      ([m, s]) => {
        movies = m;
        stats = s;
      },
      (e) => {
        movieError = errorMessage(e);
      },
    ),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-8">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-title font-bold">관리</h1>
        <nav aria-label="관리 항목" className="flex gap-3 text-label text-text-2">
          <a href="#movies-manage-title" className="hover:text-text hover:underline">
            영화
          </a>
          <a href="#weekly-manage-title" className="hover:text-text hover:underline">
            위클리 할 일
          </a>
        </nav>
      </div>

      <section aria-labelledby="movies-manage-title" className="flex scroll-mt-4 flex-col gap-2">
        <h2 id="movies-manage-title" className="scroll-mt-4 font-bold">
          영화
        </h2>
        <p className="-mt-1 text-label break-keep text-text-2">
          상태를 고르면 날짜가 자동으로 채워집니다. 차주개봉 = 다음 수요일 개봉, 차주종영 = 다가오는 화요일까지 상영.
          요일이 다른 영화는 ‘수정’에서 날짜만 고치세요. 그 날짜가 지나면 상태가 저절로 상영중·종영으로 바뀝니다.
          차주종영 영화와 만료 7일 전부터의 KDM은 일지의 ‘다가오는 일정’에 나옵니다.
        </p>
        {movieError ? (
          <p role="alert" className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-need-t">
            영화 목록을 불러오지 못했습니다. 새로고침해 주세요. ({movieError})
          </p>
        ) : (
          <MovieManager initialMovies={movies} stats={stats} today={todayStr} />
        )}
      </section>

      <section aria-labelledby="weekly-manage-title" className="flex flex-col gap-2">
        <h2 id="weekly-manage-title" className="scroll-mt-4 font-bold">
          위클리 할 일
        </h2>
        <p className="-mt-1 text-label text-text-2">
          요일마다 하는 일입니다. 여기서 고친 내용은 일지 맨 위 위클리 칸에 바로 반영됩니다.
        </p>
        {weeklyError ? (
          <p role="alert" className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-need-t">
            위클리 할 일을 불러오지 못했습니다. 새로고침해 주세요. ({weeklyError})
          </p>
        ) : (
          <WeeklyTaskManager initialTasks={tasks} today={todayStr} />
        )}
      </section>
    </main>
  );
}

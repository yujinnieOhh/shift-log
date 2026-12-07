import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { listEntriesByDate, listUpcoming } from "@/lib/db/entries";
import { listCategories } from "@/lib/db/categories";
import { getDayNote } from "@/lib/db/dayNotes";
import { listWeeklyChecks, listWeeklyTasks, type WeeklyTask } from "@/lib/db/weekly";
import { listMovies } from "@/lib/db/movies";
import { listVisibleNews } from "@/lib/db/appNews";
import type { NewsItem } from "@/lib/news";
import { parseDateParam, today } from "@/lib/date";
import type { Category, LogEntry, Movie } from "@/lib/db/types";
import { DateNav } from "@/components/log/DateNav";
import { SearchBox } from "@/components/SearchBox";
import { DayNote } from "@/components/log/DayNote";
import { WeeklyChecklist } from "@/components/log/WeeklyChecklist";
import { LogBoard } from "@/components/log/LogBoard";
import { errorMessage } from "@/lib/errors";

/**
 * 일지 페이지. 주소의 ?date=YYYY-MM-DD 로 날짜를 정하고, 없거나 잘못된 값이면 오늘(KST).
 * 서버에서 그 날짜의 항목, 다가오는 일정, 카테고리·영화 목록을 읽어 LogBoard(클라이언트)에 넘긴다.
 */
export default async function LogPage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const explicitDate = parseDateParam(params.date);
  const todayStr = today();
  const date = explicitDate ?? todayStr;
  // 다가오는 일정은 어느 날짜에서든 읽는다(그 날 등록한 예정 일정 + 바로 다음 날 일정).
  const supabase = await createClient();

  let entries: LogEntry[] = [];
  let upcoming: LogEntry[] = [];
  let categories: Category[] = [];
  let movies: Movie[] = [];
  let news: NewsItem[] = [];
  // 날짜별 "기본 정보". undefined = 그 기능의 테이블이 아직 없음(이때는 칸을 숨긴다), null = 저장한 적 없음.
  let dayNote: Awaited<ReturnType<typeof getDayNote>> | undefined;
  // 위클리 할 일과 이 날짜의 체크. undefined = 테이블이 아직 없음(이때는 칸을 숨긴다).
  let weekly: { tasks: WeeklyTask[]; checked: string[] } | undefined;
  let loadError: string | null = null;
  try {
    [entries, upcoming, categories, movies, dayNote, weekly, news] = await Promise.all([
      listEntriesByDate(supabase, date),
      listUpcoming(supabase, date),
      listCategories(supabase),
      listMovies(supabase),
      getDayNote(supabase, date).catch(() => undefined),
      Promise.all([listWeeklyTasks(supabase), listWeeklyChecks(supabase, date)]).then(
        ([tasks, checked]) => ({ tasks, checked }),
        () => undefined,
      ),
      listVisibleNews(supabase),
    ]);
  } catch (e) {
    loadError = errorMessage(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-6 py-8">
      <DateNav date={date} followsToday={explicitDate === null}>
        {/* 검색창은 일지 맨 윗줄 오른쪽. 주소의 검색어를 읽으므로 Suspense 로 감싼다(Next.js 요구 사항) */}
        <Suspense fallback={null}>
          <SearchBox />
        </Suspense>
      </DateNav>

      {/* 기본 정보(왼쪽) · 위클리(오른쪽)를 같은 너비로 나란히. 좁은 화면에서는 위아래로 쌓는다.
          둘 중 하나만 있으면(테이블을 아직 안 만든 경우) 한 칸이 전체 너비를 쓴다.
          key: 날짜가 바뀌면 그 날짜의 내용으로 새로 만든다. */}
      {!loadError && (dayNote !== undefined || weekly !== undefined) && (
        <div
          className={`grid items-start gap-3 ${dayNote !== undefined && weekly !== undefined ? "sm:grid-cols-2" : ""}`}
        >
          {dayNote !== undefined && (
            <DayNote
              key={`note-${date}`}
              date={date}
              initialContent={dayNote?.content ?? null}
            />
          )}
          {weekly !== undefined && (
            <WeeklyChecklist
              key={`weekly-${date}`}
              date={date}
              today={todayStr}
              tasks={weekly.tasks}
              initialChecked={weekly.checked}
            />
          )}
        </div>
      )}

      {loadError ? (
        <p
          role="alert"
          className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-need-t"
        >
          일지를 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        // key=date: 날짜가 바뀌면 LogBoard 를 새로 만들어 이전 날짜의 state 가 섞이지 않게 한다.
        <LogBoard
          key={`board-${date}`}
          date={date}
          today={todayStr}
          initialEntries={entries}
          initialUpcoming={upcoming}
          categories={categories}
          initialMovies={movies}
          news={news}
        />
      )}
    </main>
  );
}

import { createClient } from "@/lib/supabase/server";
import { listEntriesByDate, listUpcoming } from "@/lib/db/entries";
import { listCategories } from "@/lib/db/categories";
import { parseDateParam, today } from "@/lib/date";
import type { Category, LogEntry } from "@/lib/db/types";
import { DateNav } from "@/components/log/DateNav";
import { LogBoard } from "@/components/log/LogBoard";
import { logout } from "./login/actions";

/**
 * 일지 페이지. 주소의 ?date=YYYY-MM-DD 로 날짜를 정하고, 없거나 잘못된 값이면 오늘(KST).
 * 서버에서 그 날짜의 항목, 다가오는 일정(오늘일 때만), 카테고리 목록을 읽어 LogBoard(클라이언트)에 넘긴다.
 */
export default async function LogPage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const explicitDate = parseDateParam(params.date);
  const todayStr = today();
  const date = explicitDate ?? todayStr;
  // 다가오는 일정은 오늘 일지를 볼 때만 함께 보여 준다.
  const isToday = date === todayStr;
  const supabase = await createClient();

  let entries: LogEntry[] = [];
  let upcoming: LogEntry[] | null = null;
  let categories: Category[] = [];
  let loadError: string | null = null;
  try {
    [entries, upcoming, categories] = await Promise.all([
      listEntriesByDate(supabase, date),
      isToday ? listUpcoming(supabase, todayStr) : Promise.resolve(null),
      listCategories(supabase),
    ]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-6 py-8">
      <div className="flex items-start justify-between gap-4">
        <DateNav date={date} followsToday={explicitDate === null} />
        <form action={logout} className="shrink-0 pt-1.5">
          <button type="submit" className="text-label text-text-3 hover:text-text">
            로그아웃
          </button>
        </form>
      </div>

      {loadError ? (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          일지를 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        // key=date: 날짜가 바뀌면 LogBoard 를 새로 만들어 이전 날짜의 state 가 섞이지 않게 한다.
        <LogBoard
          key={date}
          date={date}
          today={todayStr}
          initialEntries={entries}
          initialUpcoming={upcoming}
          categories={categories}
        />
      )}
    </main>
  );
}

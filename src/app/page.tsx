import { createClient } from "@/lib/supabase/server";
import { listEntriesByDate } from "@/lib/db/entries";
import { listCategories } from "@/lib/db/categories";
import { today } from "@/lib/date";
import type { Category, LogEntry } from "@/lib/db/types";
import { DateHeader } from "@/components/log/DateHeader";
import { LogBoard } from "@/components/log/LogBoard";
import { logout } from "./login/actions";

/**
 * 일지 페이지. 서버에서 그 날짜의 항목과 카테고리 목록을 읽어 LogBoard(클라이언트)에 넘긴다.
 * 지금은 오늘 날짜 고정. 날짜 이동은 FE-09·FE-10 에서 추가.
 */
export default async function LogPage() {
  const date = today();
  const supabase = await createClient();

  let entries: LogEntry[] = [];
  let categories: Category[] = [];
  let loadError: string | null = null;
  try {
    [entries, categories] = await Promise.all([
      listEntriesByDate(supabase, date),
      listCategories(supabase),
    ]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-6 py-8">
      <div className="flex items-baseline justify-between">
        <DateHeader date={date} />
        <form action={logout}>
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
        <LogBoard key={date} date={date} initialEntries={entries} categories={categories} />
      )}
    </main>
  );
}

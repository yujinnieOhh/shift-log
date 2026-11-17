import { createClient } from "@/lib/supabase/server";
import { listEntriesByDate } from "@/lib/db/entries";
import { today } from "@/lib/date";
import { DateHeader } from "@/components/log/DateHeader";
import { EntryList } from "@/components/log/EntryList";
import { logout } from "./login/actions";

/**
 * 일지 페이지. 서버 컴포넌트에서 날짜의 항목을 읽어 그린다.
 * FE-02: 오늘 날짜 고정, 읽기 전용. 작성(FE-03~)·날짜 이동(FE-09)은 이후 단계에서 추가.
 */
export default async function LogPage() {
  const date = today();
  const supabase = await createClient();

  let entries: Awaited<ReturnType<typeof listEntriesByDate>> = [];
  let loadError: string | null = null;
  try {
    entries = await listEntriesByDate(supabase, date);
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
        <EntryList entries={entries} />
      )}
    </main>
  );
}

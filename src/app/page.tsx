import { createClient } from "@/lib/supabase/server";
import { listEntriesByDate } from "@/lib/db/entries";
import { today, toTimeString } from "@/lib/date";
import { STATUS_LABEL } from "@/lib/db/types";
import { addTestEntry } from "./actions";
import { logout } from "./login/actions";

/**
 * 연결 확인용 임시 화면 (수요일). 목요일에 실제 일지 화면을 직접 만들면서 교체할 것.
 * 확인 항목: 로그인 세션 유지 → 오늘 날짜(KST) 조회 → 저장 → 새로고침 후 유지.
 */
export default async function Home() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return (
      <main className="p-6">
        <p>
          <code>.env.local</code> 이 없습니다. <code>.env.local.example</code> 을 복사해 Supabase URL 과 anon key 를
          넣고 dev 서버를 다시 켜 주세요.
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const date = today();
  let entries: Awaited<ReturnType<typeof listEntriesByDate>> = [];
  let loadError: string | null = null;
  try {
    entries = await listEntriesByDate(supabase, date);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">연결 확인 — {date} (KST)</h1>
        <form action={logout}>
          <button type="submit" className="text-sm underline">로그아웃</button>
        </form>
      </header>

      <form action={addTestEntry} className="flex gap-2">
        <input
          name="content"
          placeholder="테스트 항목 내용"
          required
          className="flex-1 rounded-md border border-border bg-surface px-3 py-2"
        />
        <button type="submit" className="rounded bg-ink px-3 py-2 text-on-ink hover:bg-ink-hover">
          저장
        </button>
      </form>

      {loadError && (
        <p role="alert" className="rounded border border-need-bd bg-need-bg p-3 text-sm text-need-t">
          조회 실패: {loadError}
          <br />
          로그인 계정이 members 명단에 없으면 RLS 때문에 빈 결과가 오거나 저장이 거부됩니다.
        </p>
      )}

      <ul className="divide-y divide-border rounded-md border border-border bg-surface">
        {entries.length === 0 && (
          <li className="p-3 text-sm text-text-3">오늘 항목이 없습니다.</li>
        )}
        {entries.map((e) => (
          <li key={e.id} className="flex items-baseline gap-3 p-3 text-sm">
            <span className="num text-text-3">{toTimeString(e.created_at)}</span>
            <span className="rounded-sm border border-border px-1.5 text-xs">{e.category}</span>
            <span className="flex-1">{e.content}</span>
            {e.status && <span className="text-xs">{STATUS_LABEL[e.status]}</span>}
          </li>
        ))}
      </ul>
    </main>
  );
}

import { listAllNews } from "@/lib/db/appNews";
import { today } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import type { NewsItem } from "@/lib/news";
import { createClient } from "@/lib/supabase/server";
import { NewsAdmin } from "@/components/admin/NewsAdmin";

/** 어드민 첫 화면: 앱 소식 쓰기 · 등록한 글 고치기 · 내리기 */
export default async function AdminNewsPage() {
  const supabase = await createClient();
  let news: NewsItem[] = [];
  let loadError: string | null = null;
  try {
    news = await listAllNews(supabase);
  } catch (e) {
    loadError = errorMessage(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <h1 className="text-title font-bold">앱 소식</h1>
      <p className="-mt-2 text-label break-keep text-text-2">
        여기서 등록한 글은 매장 화면의 [앱 소식]에 바로 보이고, 등록한 날 일지 맨 위 [알림]에 “앱 소식에 새 글이 있습니다”가
        생깁니다. 등록 시각은 [등록]을 누르는 순간 분 단위로 자동 기록됩니다.
      </p>
      {loadError ? (
        <p role="alert" className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          앱 소식을 불러오지 못했습니다. SQL 010을 실행했는지 확인해 주세요. ({loadError})
        </p>
      ) : (
        <NewsAdmin initialNews={news} today={today()} />
      )}
    </main>
  );
}

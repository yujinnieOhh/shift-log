import { createClient } from "@/lib/supabase/server";
import { listFeedback } from "@/lib/db/feedback";
import { today } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import type { Feedback } from "@/lib/db/types";
import { FeedbackList } from "@/components/feedback/FeedbackList";

/**
 * 받은 피드백 보기 (어드민). 주소: /admin/feedback
 * 매장 화면 오른쪽 아래 [피드백] 버튼으로 보낸 글이 모인다. 매장 계정은 보내기만 하고 읽을 수 없다(DB 규칙, SQL 010).
 * 누가 보냈는지는 저장하지 않는다(공유 계정).
 */
export default async function FeedbackPage() {
  const supabase = await createClient();
  let items: Feedback[] = [];
  let loadError: string | null = null;
  try {
    items = await listFeedback(supabase);
  } catch (e) {
    loadError = errorMessage(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <h1 className="flex items-baseline gap-2 text-title font-bold">
        받은 피드백
        {!loadError && <span className="num text-label font-semibold text-text-3">{items.length}건</span>}
      </h1>
      <p className="-mt-2 text-text-2">
        화면 오른쪽 아래 ‘피드백’ 버튼으로 남긴 글이 최근 것부터 모입니다. 어느 화면에서 언제 보냈는지 함께 보입니다.
      </p>

      {loadError ? (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          피드백을 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        <FeedbackList initial={items} today={today()} />
      )}
    </main>
  );
}

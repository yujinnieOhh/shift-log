import { createClient } from "@/lib/supabase/server";
import { listFeedback } from "@/lib/db/feedback";
import { today } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import type { Feedback } from "@/lib/db/types";
import { FeedbackList } from "@/components/feedback/FeedbackList";

/**
 * 받은 피드백 보기. 주소: /feedback
 * 상단 메뉴에는 넣지 않았다(시범운영 동안 운영자가 확인하는 화면이라 평소 업무 화면과 섞지 않으려고).
 * 화면 어디에도 링크를 두지 않았고, 이 주소를 직접 입력해 들어온다. 매니저들이 서로의 글을 보게 되면 솔직한 단점을 덜 쓸 수 있어서다.
 * (같은 공유 계정이라 주소를 알면 볼 수는 있다. 막는 것이 아니라 드러내지 않는 수준이다.)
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
      <h1 className="flex items-baseline gap-2 font-point text-title">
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

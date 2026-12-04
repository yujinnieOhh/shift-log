import { createClient } from "@/lib/supabase/server";
import { listWeeklyTasks, type WeeklyTask } from "@/lib/db/weekly";
import { today } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import { WeeklyTaskManager } from "@/components/manage/WeeklyTaskManager";

/**
 * 관리 화면. 매장에서 쓰는 목록을 직접 고치는 곳이다.
 * 지금은 위클리 할 일만 있고, 일지 내보내기·인쇄 같은 기능도 앞으로 여기에 모은다.
 */
export default async function ManagePage() {
  const supabase = await createClient();
  const todayStr = today();

  let tasks: WeeklyTask[] = [];
  let loadError: string | null = null;
  try {
    // 삭제해서 끝난 할 일(ends_on 이 있음)은 지난 일지 기록용으로만 남아 있으므로 여기서는 뺀다.
    tasks = (await listWeeklyTasks(supabase)).filter((t) => t.ends_on === null);
  } catch (e) {
    loadError = errorMessage(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
      <h1 className="text-title font-bold">관리</h1>

      <section aria-labelledby="weekly-manage-title" className="flex flex-col gap-2">
        <h2 id="weekly-manage-title" className="font-bold">
          위클리 할 일
        </h2>
        <p className="-mt-1 text-label text-text-2">
          요일마다 하는 일입니다. 여기서 고친 내용은 일지 맨 위 위클리 칸에 바로 반영됩니다.
        </p>
        {loadError ? (
          <p role="alert" className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-need-t">
            위클리 할 일을 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
          </p>
        ) : (
          <WeeklyTaskManager initialTasks={tasks} today={todayStr} />
        )}
      </section>
    </main>
  );
}

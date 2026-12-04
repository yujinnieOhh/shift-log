"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  compareTasks,
  createWeeklyTask,
  describeRule,
  removeWeeklyTask,
  updateWeeklyTask,
  type WeeklyTask,
  type WeeklyTaskInput,
} from "@/lib/db/weekly";
import { logEvent } from "@/lib/db/usage";
import { errorMessage } from "@/lib/errors";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WeeklyTaskForm } from "./WeeklyTaskForm";

type Props = {
  /** 지금 쓰는 위클리 할 일(삭제해서 끝난 것은 빼고) */
  initialTasks: WeeklyTask[];
  /** 오늘 (KST). 삭제할 때 어느 날까지 남길지 정하는 데 쓴다. */
  today: string;
};

/**
 * 관리 화면의 위클리 할 일 목록: 추가 · 수정 · 삭제.
 * 여기서 바꾼 내용은 일지의 위클리 칸에 바로 반영된다(같은 테이블을 읽으므로).
 */
export function WeeklyTaskManager({ initialTasks, today }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [tasks, setTasks] = useState(initialTasks);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<WeeklyTask | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const sorted = useMemo(() => [...tasks].sort(compareTasks), [tasks]);

  function fail(where: string, e: unknown): never {
    logEvent(supabase, "error", { where, message: errorMessage(e).slice(0, 200) });
    throw e;
  }

  async function add(input: WeeklyTaskInput) {
    const sortOrder = tasks.reduce((max, t) => Math.max(max, t.sort_order), 0) + 1;
    try {
      const saved = await createWeeklyTask(supabase, { ...input, sort_order: sortOrder });
      setTasks((prev) => [...prev, saved]);
      logEvent(supabase, "weekly_task_change", { action: "create", monthly: input.weeks_of_month !== null });
    } catch (e) {
      fail("weekly_task_create", e);
    }
  }

  async function update(id: string, input: WeeklyTaskInput) {
    try {
      // 고치면 오늘부터 새 할 일이 되어 id 가 바뀔 수 있다(지난 날짜는 예전 것 그대로). 목록에서는 바꿔 끼운다.
      const saved = await updateWeeklyTask(supabase, id, input, today);
      setTasks((prev) => prev.map((t) => (t.id === id ? saved : t)));
      setEditingId(null);
      logEvent(supabase, "weekly_task_change", { action: "update", monthly: input.weeks_of_month !== null });
    } catch (e) {
      fail("weekly_task_update", e);
    }
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      const result = await removeWeeklyTask(supabase, removing, today);
      setTasks((prev) => prev.filter((t) => t.id !== removing.id));
      if (editingId === removing.id) setEditingId(null);
      setRemoving(null);
      logEvent(supabase, "weekly_task_change", { action: result === "deleted" ? "delete" : "end" });
    } catch (e) {
      setRemoveError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      logEvent(supabase, "error", { where: "weekly_task_remove", message: errorMessage(e).slice(0, 200) });
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {sorted.length === 0 ? (
        <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
          아직 등록된 위클리 할 일이 없습니다. 아래에서 추가하세요.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-sm border border-border bg-surface">
          {sorted.map((task, i) => (
            <li key={task.id} className="px-3 py-2">
              {editingId === task.id ? (
                <WeeklyTaskForm
                  initial={task}
                  submitLabel="저장"
                  onSubmit={(input) => update(task.id, input)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div className="flex items-center gap-3">
                  <span className="num w-6 shrink-0 text-text-3">{i + 1}.</span>
                  <span className="min-w-0 flex-1 break-keep">{task.title}</span>
                  <span className="shrink-0 text-label text-text-2">{describeRule(task)}</span>
                  <button
                    type="button"
                    onClick={() => setEditingId(task.id)}
                    aria-label={`${task.title} 수정`}
                    className="h-7 shrink-0 rounded-md border border-border-strong px-2.5 text-label font-medium hover:bg-surface-2"
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoveError(null);
                      setRemoving(task);
                    }}
                    aria-label={`${task.title} 삭제`}
                    className="h-7 shrink-0 rounded-md border border-border-strong px-2.5 text-label font-medium text-need-t hover:border-need-bd hover:bg-need-bg"
                  >
                    삭제
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-md border border-border bg-surface p-3 shadow-sm">
        <h3 className="mb-2 font-semibold">할 일 추가</h3>
        <WeeklyTaskForm submitLabel="추가" onSubmit={add} />
      </div>

      <ConfirmDialog
        open={removing !== null}
        title="위클리 할 일 삭제"
        confirmLabel="삭제"
        busy={removeBusy}
        error={removeError}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoving(null)}
      >
        {removing && (
          <>
            <p>
              <strong className="font-semibold text-text">{removing.title}</strong> ({describeRule(removing)})
            </p>
            <p className="mt-1">앞으로의 일지에 나오지 않습니다. 지난 일지에는 체크 여부와 함께 그대로 남습니다.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

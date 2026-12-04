"use client";

import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isDueOn, ruleLabel, setWeeklyCheck, type WeeklyTask } from "@/lib/db/weekly";
import { logEvent } from "@/lib/db/usage";
import { diffDays } from "@/lib/date";
import { errorMessage } from "@/lib/errors";
import { useStoredOpen } from "@/lib/useStoredOpen";

type Props = {
  /** 일지 날짜 "YYYY-MM-DD" (KST) */
  date: string;
  /** 오늘 날짜 (KST). 사용 로그에 "며칠 지난 일지에서 체크했는지"를 남길 때 쓴다. */
  today: string;
  /** 위클리 할 일 전체. 이 날짜에 해당하는 것만 골라 보여 준다. */
  tasks: WeeklyTask[];
  /** 이 날짜에 이미 체크된 할 일 id */
  initialChecked: string[];
};

/**
 * 위클리: 요일마다 하는 할 일을 그 날짜 일지에 체크박스로 보여 준다. 기본 정보 옆에 있다.
 * - 매주 하는 일은 요일만 맞으면, "둘째·넷째 수" 같은 일은 그 주에만 나온다(규칙은 isDueOn).
 * - 누르면 바로 저장된다. 체크는 날짜마다 따로라서 다음 주 같은 요일에는 다시 빈칸으로 나온다.
 * - 저장이 실패하면 체크를 원래대로 돌리고 알려 준다(된 것처럼 보이지 않게).
 */
export function WeeklyChecklist({ date, today, tasks, initialChecked }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useStoredOpen("shiftlog:weekly-open");
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set(initialChecked));
  const [failed, setFailed] = useState(false);
  // 저장 중인 할 일. 응답이 오기 전에 같은 칸을 또 누르면 무시해서 요청 순서가 꼬이지 않게 한다.
  const inFlight = useRef(new Set<string>());

  const due = useMemo(() => tasks.filter((t) => isDueOn(t, date)), [tasks, date]);
  const doneCount = due.filter((t) => checked.has(t.id)).length;
  const allDone = due.length > 0 && doneCount === due.length;

  function apply(id: string, on: boolean) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function toggle(id: string, on: boolean) {
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    apply(id, on);
    setFailed(false);
    try {
      await setWeeklyCheck(supabase, id, date, on);
      // 사용 로그: 할 일 이름은 남기지 않는다. 체크했는지, 며칠 지난 일지에서 했는지만.
      logEvent(supabase, "weekly_check", { checked: on, days_ago: diffDays(date, today) });
    } catch (e) {
      apply(id, !on);
      setFailed(true);
      if (!open) setOpen(true);
      logEvent(supabase, "error", { where: "weekly_check", message: errorMessage(e).slice(0, 200) });
    } finally {
      inFlight.current.delete(id);
    }
  }

  const panelId = `weekly-${date}`;

  return (
    <section aria-label="위클리 할 일" className="rounded-md border border-border bg-surface shadow-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <span
          aria-hidden="true"
          className={`shrink-0 text-[10px] text-text-3 transition-transform ${open ? "rotate-90" : ""}`}
        >
          ▶
        </span>
        <span className="font-semibold">위클리</span>
        {due.length > 0 && (
          <span className={`num text-label font-semibold ${allDone ? "text-plan-t" : "text-text-3"}`}>
            {doneCount}/{due.length}
            <span className="sr-only"> 완료</span>
          </span>
        )}
      </button>

      {open && (
        <div id={panelId} className="border-t border-border px-3 py-2">
          {due.length === 0 ? (
            <p className="py-1 text-label text-text-3">
              {tasks.length === 0 ? "아직 등록된 위클리 할 일이 없습니다." : "이 날은 위클리 할 일이 없습니다."}
            </p>
          ) : (
            <ul className="flex flex-col">
              {due.map((task) => {
                const on = checked.has(task.id);
                const rule = ruleLabel(task);
                return (
                  <li key={task.id}>
                    <label className="-mx-1 flex cursor-pointer items-start gap-2 rounded-sm px-1 py-1 leading-6 hover:bg-surface-2">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => void toggle(task.id, e.target.checked)}
                        className="mt-1 h-4 w-4 shrink-0 accent-ink"
                      />
                      <span className={`min-w-0 flex-1 break-keep ${on ? "text-text-3 line-through" : ""}`}>
                        {task.title}
                      </span>
                      {rule && <span className="shrink-0 text-label leading-6 text-text-3">{rule}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {failed && (
            <p role="alert" className="text-label text-need-t">
              체크를 저장하지 못했습니다. 다시 눌러 주세요.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

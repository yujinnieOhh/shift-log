import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 위클리 할 일 (supabase/006_weekly_and_categories.sql 의 weekly_tasks 와 1:1).
 * 요일마다 하는 일과 그 규칙이다. 날짜별로 했는지는 weekly_checks 에 따로 남긴다.
 */
export type WeeklyTask = {
  id: string;
  title: string;
  /** 하는 요일. 0=일 1=월 … 6=토 */
  weekdays: number[];
  /** 그 달의 몇 번째 그 요일인지 (1~5, -1=마지막). null = 매주 */
  weeks_of_month: number[] | null;
  sort_order: number;
  /** 이 할 일이 있었던 기간 "YYYY-MM-DD". ends_on 이 null 이면 계속 */
  starts_on: string;
  ends_on: string | null;
  created_at: string;
};

const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
const NTH_LABEL: Record<number, string> = { 1: "첫째", 2: "둘째", 3: "셋째", 4: "넷째", 5: "다섯째", [-1]: "마지막" };

/**
 * 그 할 일이 날짜 X 에 해야 하는 일인지.
 * - 요일이 맞아야 하고, X 가 그 할 일이 있던 기간(starts_on ~ ends_on) 안이어야 한다.
 * - weeks_of_month 가 있으면 X 가 그 달의 몇 번째 그 요일인지도 맞아야 한다.
 *   "둘째 수요일" = 그 달에 두 번째로 오는 수요일(8~14일). 마지막(-1)은 7일 뒤가 다음 달인 날.
 */
export function isDueOn(task: Pick<WeeklyTask, "weekdays" | "weeks_of_month" | "starts_on" | "ends_on">, date: string): boolean {
  if (date < task.starts_on) return false;
  if (task.ends_on !== null && date > task.ends_on) return false;

  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (!task.weekdays.includes(weekday)) return false;
  if (task.weeks_of_month === null) return true;

  const nth = Math.floor((d - 1) / 7) + 1;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isLast = d + 7 > daysInMonth;
  return task.weeks_of_month.includes(nth) || (isLast && task.weeks_of_month.includes(-1));
}

/**
 * 매주가 아닌 할 일의 규칙을 짧게: "둘째·넷째 수", "마지막 수".
 * 매주 하는 일은 빈 문자열(따로 적을 필요가 없다).
 */
export function ruleLabel(task: Pick<WeeklyTask, "weekdays" | "weeks_of_month">): string {
  if (task.weeks_of_month === null) return "";
  const nth = [...task.weeks_of_month]
    .sort((a, b) => (a === -1 ? 9 : a) - (b === -1 ? 9 : b))
    .map((n) => NTH_LABEL[n])
    .join("·");
  const days = [...task.weekdays].sort((a, b) => a - b).map((w) => WEEKDAY_LABEL[w]).join("·");
  return `${nth} ${days}`;
}

/** 위클리 할 일 전체(그만둔 것 포함, 정해진 순서대로). 몇 개 안 되므로 다 읽고 날짜 판단은 isDueOn 으로 한다. */
export async function listWeeklyTasks(supabase: SupabaseClient): Promise<WeeklyTask[]> {
  const { data, error } = await supabase
    .from("weekly_tasks")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as WeeklyTask[];
}

/** 그 날짜에 체크된 할 일 id 목록 */
export async function listWeeklyChecks(supabase: SupabaseClient, date: string): Promise<string[]> {
  const { data, error } = await supabase.from("weekly_checks").select("task_id").eq("check_date", date);
  if (error) throw error;
  return (data as { task_id: string }[]).map((r) => r.task_id);
}

/**
 * 체크하기 / 체크 풀기.
 * 체크 = 행 만들기(이미 있으면 그대로), 풀기 = 행 지우기. 같은 요청이 두 번 가도 결과가 같다.
 */
export async function setWeeklyCheck(supabase: SupabaseClient, taskId: string, date: string, checked: boolean): Promise<void> {
  const { error } = checked
    ? await supabase
        .from("weekly_checks")
        .upsert({ task_id: taskId, check_date: date }, { onConflict: "task_id,check_date", ignoreDuplicates: true })
    : await supabase.from("weekly_checks").delete().eq("task_id", taskId).eq("check_date", date);
  if (error) throw error;
}

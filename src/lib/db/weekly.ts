import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/date";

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

export const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
/** 화면에 요일을 늘어놓는 순서: 월 화 수 목 금 토 일 (매장 업무는 월요일부터 센다) */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
/** 화면에 "몇째 주"를 늘어놓는 순서 */
export const NTH_ORDER = [1, 2, 3, 4, 5, -1];
export const NTH_LABEL: Record<number, string> = { 1: "첫째", 2: "둘째", 3: "셋째", 4: "넷째", 5: "다섯째", [-1]: "마지막" };

const byWeekday = (a: number, b: number) => WEEKDAY_ORDER.indexOf(a) - WEEKDAY_ORDER.indexOf(b);
const byNth = (a: number, b: number) => NTH_ORDER.indexOf(a) - NTH_ORDER.indexOf(b);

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
 * 매주 하는 일은 빈 문자열(일지의 위클리 칸에서는 따로 적을 필요가 없다).
 */
export function ruleLabel(task: Pick<WeeklyTask, "weekdays" | "weeks_of_month">): string {
  if (task.weeks_of_month === null) return "";
  const nth = [...task.weeks_of_month].sort(byNth).map((n) => NTH_LABEL[n]).join("·");
  const days = [...task.weekdays].sort(byWeekday).map((w) => WEEKDAY_LABEL[w]).join("·");
  return `${nth} ${days}`;
}

/** 규칙 전체 문장: "매주 월·목", "매달 둘째·넷째 수요일", "매일". 관리 화면에서 쓴다. */
export function describeRule(task: Pick<WeeklyTask, "weekdays" | "weeks_of_month">): string {
  const sorted = [...task.weekdays].sort(byWeekday);
  if (task.weeks_of_month === null) {
    return sorted.length === 7 ? "매일" : `매주 ${sorted.map((w) => WEEKDAY_LABEL[w]).join("·")}`;
  }
  const nth = [...task.weeks_of_month].sort(byNth).map((n) => NTH_LABEL[n]).join("·");
  return `매달 ${nth} ${sorted.map((w) => `${WEEKDAY_LABEL[w]}요일`).join("·")}`;
}

/** 관리 화면 순서: 첫 요일(월→일) → 정해 둔 순서 */
export function compareTasks(a: WeeklyTask, b: WeeklyTask): number {
  const first = (t: WeeklyTask) => Math.min(...t.weekdays.map((w) => WEEKDAY_ORDER.indexOf(w)));
  return first(a) - first(b) || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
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

export type WeeklyTaskInput = Pick<WeeklyTask, "title" | "weekdays" | "weeks_of_month">;

/** 새 할 일. 시작일은 DB 가 KST 오늘로 채운다(그래서 지난 날짜 일지에는 나오지 않는다). */
export async function createWeeklyTask(
  supabase: SupabaseClient,
  input: WeeklyTaskInput & { sort_order: number },
): Promise<WeeklyTask> {
  const { data, error } = await supabase.from("weekly_tasks").insert(input).select().single();
  if (error) throw error;
  return data as WeeklyTask;
}

/**
 * 이름·요일·규칙 고치기 = "오늘부터 새 규칙". 지난 날짜 일지는 예전 이름·규칙 그대로 남는다.
 * DB 함수 revise_weekly_task(supabase/007) 가 한 번에 처리한다:
 * 오늘 이전부터 있던 할 일이면 예전 것을 어제로 끝내고 새 할 일을 오늘부터 만든다(id 가 바뀐다).
 * 오늘 만든 할 일이면 그 자리에서 고친다.
 * @returns 고친 뒤의(오늘부터 쓰는) 할 일
 */
export async function updateWeeklyTask(
  supabase: SupabaseClient,
  id: string,
  input: WeeklyTaskInput,
  today: string,
): Promise<WeeklyTask> {
  const { data, error } = await supabase.rpc("revise_weekly_task", {
    p_id: id,
    p_title: input.title,
    p_weekdays: input.weekdays,
    p_weeks_of_month: input.weeks_of_month,
    p_today: today,
  });
  if (error) throw error;
  return data as WeeklyTask;
}

/**
 * 할 일 삭제 = "앞으로 안 나오게". 지난 날짜 일지는 체크했든 안 했든 그대로 남긴다(그날 할 일이었다는 기록).
 * - 행을 지우지 않고 끝나는 날(ends_on)만 넣는다. 끝나는 날 = 어제.
 *   단 오늘 이미 체크했으면 오늘(오늘 일지에서 체크한 기록이 갑자기 사라지지 않게).
 * - 오늘 만들고 오늘 체크하지 않은 할 일은 남길 날짜가 없으므로 행을 지운다.
 * @returns 실제로 지웠으면 "deleted", 끝나는 날만 넣었으면 "ended"
 */
export async function removeWeeklyTask(
  supabase: SupabaseClient,
  task: Pick<WeeklyTask, "id" | "starts_on">,
  today: string,
): Promise<"deleted" | "ended"> {
  const { data: checks, error: readError } = await supabase
    .from("weekly_checks")
    .select("check_date")
    .eq("task_id", task.id)
    .eq("check_date", today);
  if (readError) throw readError;

  const lastDay = checks.length > 0 ? today : addDays(today, -1);
  if (lastDay < task.starts_on) {
    const { error } = await supabase.from("weekly_tasks").delete().eq("id", task.id);
    if (error) throw error;
    return "deleted";
  }
  const { error } = await supabase.from("weekly_tasks").update({ ends_on: lastDay }).eq("id", task.id);
  if (error) throw error;
  return "ended";
}

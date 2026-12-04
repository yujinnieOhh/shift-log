/**
 * 날짜 유틸. 이 앱의 "날짜"는 전부 한국 시간(KST) 기준 YYYY-MM-DD 문자열이다.
 * Supabase 서버는 UTC 라 서버의 current_date 에 기대면 밤 9시 이후 날짜가 하루 밀린다.
 * 그래서 entry_date 는 항상 여기서 만든 값을 명시적으로 보낸다.
 */

const KST = "Asia/Seoul";

/** Date → "YYYY-MM-DD" (KST). 인자가 없으면 지금. */
export function toDateString(date: Date = new Date()): string {
  // sv-SE 로케일은 ISO 와 같은 "YYYY-MM-DD" 형식을 돌려준다.
  return new Intl.DateTimeFormat("sv-SE", { timeZone: KST }).format(date);
}

/** 오늘 날짜 (KST). */
export function today(): string {
  return toDateString();
}

/** "YYYY-MM-DD" 에 n 일 더하기. 달력 날짜만 다루므로 UTC 정오 기준으로 계산해 DST·시간대 영향을 피한다. */
export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d + n, 12);
  return new Date(t).toISOString().slice(0, 10);
}

/** timestamptz 문자열 → "HH:mm" (KST). 작성·수정·상태 변경 시각 표시용. */
export function toTimeString(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: KST,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23", // 24시간제 00~23 (오전/오후 없이)
  }).format(new Date(iso));
}

/** timestamptz 문자열 → "YYYY-MM-DD HH:mm" (KST). */
export function toDateTimeString(iso: string): string {
  return `${toDateString(new Date(iso))} ${toTimeString(iso)}`;
}

/** "YYYY-MM-DD" → "2026년 11월 9일 (일)" 처럼 사람이 읽는 날짜 라벨 (KST). */
export function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = new Intl.DateTimeFormat("ko-KR", { timeZone: KST, weekday: "short" }).format(date);
  return `${y}년 ${m}월 ${d}일 (${weekday})`;
}

/**
 * 상태 변경 시각 표시용. 그 일지 날짜와 같은 날 바뀌었으면 "14:32",
 * 다른 날 바뀌었으면(지난 항목을 오늘 완료 처리 등) "11/17 14:32".
 */
export function formatChangedAt(iso: string, entryDate: string): string {
  const changedDate = toDateString(new Date(iso));
  if (changedDate === entryDate) return toTimeString(iso);
  const [, m, d] = changedDate.split("-").map(Number);
  return `${m}/${d} ${toTimeString(iso)}`;
}

/**
 * 주소의 ?date= 값 검사. "YYYY-MM-DD" 형식이고 실제로 있는 날짜일 때만 돌려준다.
 * (2026-02-31 같은 값이나 엉뚱한 문자열은 null → 호출부에서 오늘로 처리)
 */
export function parseDateParam(value: string | string[] | undefined): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return addDays(value, 0) === value ? value : null;
}

/** "YYYY-MM-DD" 의 요일 0(일)~6(토). */
export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 두 날짜의 차이(일). b 가 a 보다 뒤면 양수. */
export function diffDays(a: string, b: string): number {
  const utc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** 오늘 기준으로 그 날짜가 언제인지: "오늘", "어제", "내일", "3일 전", "5일 후". */
export function relativeDayLabel(dateStr: string, todayStr: string = today()): string {
  const n = diffDays(todayStr, dateStr);
  if (n === 0) return "오늘";
  if (n === -1) return "어제";
  if (n === 1) return "내일";
  return n < 0 ? `${-n}일 전` : `${n}일 후`;
}

/** 일지 주소. 오늘은 날짜 없는 "/" (항상 오늘을 따라가는 주소), 그 외는 "/?date=YYYY-MM-DD". */
export function logHref(dateStr: string, todayStr: string = today()): string {
  return dateStr === todayStr ? "/" : `/?date=${dateStr}`;
}

/**
 * "YYYY-MM-DD" → "11/25 (수)" 짧은 날짜 라벨. 목록·버튼처럼 좁은 자리에 쓴다.
 * 올해가 아닌 날짜는 헷갈리지 않게 연도를 붙인다: "2025/12/25 (목)".
 */
export function formatShortDate(dateStr: string, todayStr: string = today()): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = new Intl.DateTimeFormat("ko-KR", { timeZone: KST, weekday: "short" }).format(date);
  const sameYear = todayStr.startsWith(`${y}-`);
  return `${sameYear ? "" : `${y}/`}${m}/${d} (${weekday})`;
}

/** 일지에서 특정 항목 위치로 바로 가는 주소. 검색 결과·다가오는 일정에서 그 줄을 찾아가게 한다. */
export function entryHref(entry: { id: string; entry_date: string }, todayStr: string = today()): string {
  return `${logHref(entry.entry_date, todayStr)}#e-${entry.id}`;
}

/** 날짜가 붙는 화면의 주소. 오늘은 날짜 없는 주소(항상 오늘을 따라감), 그 외는 "?date=YYYY-MM-DD". */
export function dateHref(basePath: string, dateStr: string, todayStr: string = today()): string {
  return dateStr === todayStr ? basePath : `${basePath}?date=${dateStr}`;
}

/** 지금 시각 "HH:mm" (KST) */
export function nowTime(date: Date = new Date()): string {
  return toTimeString(date.toISOString());
}

/** 지금이 몇 시인지 0~23 (KST) */
export function nowHour(date: Date = new Date()): number {
  return Number(nowTime(date).slice(0, 2));
}

/** KST 날짜 + "HH:mm" → DB 에 넣을 시각 문자열. 한국은 서머타임이 없어 항상 +09:00 이다. */
export function kstDateTime(dateStr: string, time: string): string {
  return `${dateStr}T${time}:00+09:00`;
}

/** 그 KST 날짜의 시작과 끝(다음 날 0시). 시각 칸으로 "이 날짜에 일어난 일"을 고를 때 쓴다. */
export function kstDayRange(dateStr: string): { from: string; to: string } {
  return { from: kstDateTime(dateStr, "00:00"), to: kstDateTime(addDays(dateStr, 1), "00:00") };
}

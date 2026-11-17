import { formatDateLabel, today } from "@/lib/date";

/** 날짜 헤더. 오늘이면 "오늘" 표시. 이전·다음·달력 이동은 FE-09 에서 추가. */
export function DateHeader({ date }: { date: string }) {
  const isToday = date === today();
  return (
    <header className="flex items-baseline gap-3">
      <h1 className="text-title font-bold">{formatDateLabel(date)}</h1>
      {isToday && (
        <span className="rounded-pill bg-ink px-2 py-0.5 text-label font-semibold text-on-ink">
          오늘
        </span>
      )}
    </header>
  );
}

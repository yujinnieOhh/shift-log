"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CalendarIcon, DatePickerButton } from "@/components/DatePickerButton";
import { addDays, dateHref, formatDateLabel, relativeDayLabel, today } from "@/lib/date";

type Props = {
  /** 지금 보고 있는 일지 날짜 "YYYY-MM-DD" */
  date: string;
  /** 주소에 날짜가 없는 상태인지. 이때는 항상 "오늘"을 따라간다. */
  followsToday: boolean;
  /** 이 화면의 기준 주소. 일지는 "/", 온도기록은 "/temperature". */
  basePath?: string;
  /** 같은 줄 오른쪽 끝에 둘 것 (일지 화면의 검색창) */
  children?: React.ReactNode;
};

const iconButton =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-surface text-text-2 hover:bg-surface-2 hover:text-text";

/**
 * 날짜 헤더 + 이동: 이전 날 · 다음 날 · 오늘 · 달력으로 날짜 선택(달력 아이콘만 있는 작은 버튼).
 * children 은 같은 줄 오른쪽 끝에 붙는다(창이 좁으면 다음 줄로 내려간다).
 * 날짜는 주소(?date=)에 담기므로 뒤로 가기·새로고침·링크 공유가 그대로 동작한다.
 */
export function DateNav({ date, followsToday, basePath = "/", children }: Props) {
  const router = useRouter();
  const todayStr = today();
  const isToday = date === todayStr;

  // 매장 PC 는 탭을 며칠씩 켜 둔다. "/" 를 보고 있는 동안 날짜가 넘어가면 새 날짜의 일지로 바꿔 준다.
  // (그대로 두면 어제 화면에 오늘 내용을 쓰게 된다.)
  useEffect(() => {
    if (!followsToday) return;
    const check = () => {
      if (document.visibilityState === "visible" && today() !== date) router.refresh();
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [followsToday, date, router]);

  return (
    <header className="flex flex-wrap items-center gap-2">
      <Link href={dateHref(basePath, addDays(date, -1), todayStr)} aria-label="이전 날" title="이전 날" className={iconButton}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>

      <h1 className="px-1 text-title font-bold">{formatDateLabel(date)}</h1>

      <Link href={dateHref(basePath, addDays(date, 1), todayStr)} aria-label="다음 날" title="다음 날" className={iconButton}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>

      {isToday ? (
        <span className="ml-1 rounded-pill bg-ink px-2 py-0.5 text-label font-semibold text-on-ink">오늘</span>
      ) : (
        <>
          <span className="ml-1 rounded-pill border border-border-strong px-2 py-0.5 text-label font-semibold text-text-2">
            {relativeDayLabel(date, todayStr)}
          </span>
          <Link
            href={basePath}
            className="inline-flex h-8 items-center rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2"
          >
            오늘로
          </Link>
        </>
      )}

      <DatePickerButton
        value={date}
        onChange={(picked) => router.push(dateHref(basePath, picked, todayStr))}
        label="달력에서 날짜 선택"
        className={iconButton}
      >
        <CalendarIcon />
      </DatePickerButton>

      {children && <div className="ml-auto flex min-w-48 flex-1 justify-end">{children}</div>}
    </header>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { addDays, formatDateLabel, logHref, relativeDayLabel, today } from "@/lib/date";

type Props = {
  /** 지금 보고 있는 일지 날짜 "YYYY-MM-DD" */
  date: string;
  /** 주소에 날짜가 없는 상태("/")인지. 이때는 항상 "오늘"을 따라간다. */
  followsToday: boolean;
};

const iconButton =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-surface text-text-2 hover:bg-surface-2 hover:text-text";

/**
 * 날짜 헤더 + 이동: 이전 날 · 다음 날 · 오늘 · 달력으로 날짜 선택.
 * 날짜는 주소(?date=)에 담기므로 뒤로 가기·새로고침·링크 공유가 그대로 동작한다.
 */
export function DateNav({ date, followsToday }: Props) {
  const router = useRouter();
  const pickerRef = useRef<HTMLInputElement>(null);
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

  function openPicker() {
    const input = pickerRef.current;
    if (!input) return;
    // showPicker 를 지원하지 않는 브라우저에서는 입력칸에 포커스만 준다.
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  }

  return (
    <header className="flex flex-wrap items-center gap-2">
      <Link href={logHref(addDays(date, -1), todayStr)} aria-label="이전 날" title="이전 날" className={iconButton}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>

      <h1 className="px-1 text-title font-bold">{formatDateLabel(date)}</h1>

      <Link href={logHref(addDays(date, 1), todayStr)} aria-label="다음 날" title="다음 날" className={iconButton}>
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
            href="/"
            className="inline-flex h-8 items-center rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2"
          >
            오늘로
          </Link>
        </>
      )}

      <span className="relative">
        <button type="button" onClick={openPicker} className={`${iconButton} w-auto gap-1.5 px-2.5`}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span className="text-body font-medium">날짜 선택</span>
        </button>
        {/* 달력은 브라우저 기본 날짜 선택기를 쓴다. 입력칸은 보이지 않게 두고 버튼이 대신 연다. */}
        <input
          ref={pickerRef}
          type="date"
          value={date}
          onChange={(e) => {
            if (e.target.value) router.push(logHref(e.target.value, todayStr));
          }}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
        />
      </span>
    </header>
  );
}

"use client";

import { useRef } from "react";

type Props = {
  /** 지금 값 "YYYY-MM-DD" (달력이 이 날짜에서 열린다) */
  value: string;
  onChange: (date: string) => void;
  /** 화면 낭독기·툴팁용 이름 */
  label: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * 누르면 브라우저 기본 달력이 열리는 버튼.
 * 날짜 입력칸(input type=date)은 보이지 않게 두고, 버튼이 그 달력만 대신 열어 준다.
 * 직접 만든 달력 대신 기본 달력을 쓰는 이유: 키보드 조작·접근성이 이미 갖춰져 있고 만들 것이 없다.
 */
export function DatePickerButton({ value, onChange, label, className, children }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function open() {
    const input = inputRef.current;
    if (!input) return;
    // showPicker 를 지원하지 않는 브라우저에서는 입력칸에 포커스만 준다.
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  }

  return (
    <span className="relative inline-flex shrink-0">
      <button type="button" onClick={open} aria-label={label} title={label} className={className}>
        {children}
      </button>
      <input
        ref={inputRef}
        type="date"
        value={value}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
      />
    </span>
  );
}

/** 달력 아이콘 */
export function CalendarIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

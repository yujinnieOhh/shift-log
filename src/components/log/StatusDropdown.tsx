"use client";

import { useCallback, useRef, useState } from "react";
import { STATUS_LABEL, type Status } from "@/lib/db/types";
import { useDismiss } from "@/lib/useDismiss";

const ORDER: Status[] = ["need", "plan", "done"];

/** 상태 칩 색 (soft: 배경 + 테두리 + 글자색) */
const COLOR: Record<Status, string> = {
  need: "border-need-bd bg-need-bg text-need-t",
  plan: "border-plan-bd bg-plan-bg text-plan-t",
  done: "border-done-bd bg-done-bg text-done-t",
};

type Props = {
  value: Status | null;
  onChange: (next: Status | null) => void;
  /** 처음부터 선택지가 펼쳐진 채로 시작할지 ("상태 넣기"를 눌러 막 꺼낸 경우) */
  defaultOpen?: boolean;
  /** 화면 낭독기용: 어느 항목의 상태인지 */
  label: string;
};

/**
 * 줄의 상태 표시. 평소에는 지금 상태 하나만 칩으로 보여 준다.
 * 칩을 누르면 나머지 상태와 "상태 없음"이 펼쳐지고, 고르면 바뀐다.
 * 세 버튼을 줄마다 늘어놓지 않아 목록이 덜 복잡하고, 지금 상태가 한눈에 들어온다.
 */
export function StatusDropdown({ value, onChange, defaultOpen = false, label }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const wrapRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrapRef, open, close);

  const others = ORDER.filter((s) => s !== value);

  function pick(next: Status | null) {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  return (
    <div ref={wrapRef} className="relative shrink-0 self-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${value ? STATUS_LABEL[value] : "없음"}. 눌러서 바꾸기`}
        title="상태 바꾸기"
        className={`inline-flex h-6 items-center gap-1 rounded-pill border px-2 text-label font-semibold ${
          value ? COLOR[value] : "border-dashed border-border-strong text-text-2"
        }`}
      >
        {value ? STATUS_LABEL[value] : "상태 선택"}
        <span aria-hidden="true" className="text-[8px] opacity-70">
          ▼
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="상태 선택"
          className="absolute top-full right-0 z-20 mt-1 flex w-max flex-col gap-1 rounded-md border border-border-strong bg-surface p-1.5 shadow-md"
        >
          {others.map((s) => (
            <li key={s} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => pick(s)}
                className={`flex h-6 w-full items-center rounded-pill border px-2.5 text-label font-semibold hover:brightness-95 ${COLOR[s]}`}
              >
                {STATUS_LABEL[s]}
              </button>
            </li>
          ))}
          {value && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => pick(null)}
                className="flex h-6 w-full items-center rounded-pill border border-dashed border-border-strong px-2.5 text-label font-medium text-text-2 hover:bg-surface-2"
              >
                상태 없음
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

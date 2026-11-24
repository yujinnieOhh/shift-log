"use client";

import { useEffect, useRef, useState } from "react";

export type MenuItem = {
  label: string;
  onSelect: () => void;
  /** 삭제처럼 조심해야 하는 항목은 빨간색으로 */
  danger?: boolean;
};

/**
 * 줄 끝의 "더보기(⋯)" 메뉴. 자주 쓰지 않는 동작(영화 태그, 날짜 옮기기, 다른 날짜에도 쓰기, 삭제 등)을 모아 둔다.
 * 아이콘을 줄마다 늘어놓으면 화면이 복잡해져서, 자주 누르는 것(상태·중요)만 밖에 두고 나머지는 여기 넣었다.
 */
export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // 바깥을 누르거나 Esc 를 누르면 닫는다
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative shrink-0 self-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title="더보기"
        className="inline-flex h-6 w-6 items-center justify-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.4" />
          <circle cx="8" cy="8" r="1.4" />
          <circle cx="13" cy="8" r="1.4" />
        </svg>
      </button>
      {open && (
        <ul
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border border-border-strong bg-surface py-1 shadow-md"
        >
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`block w-full px-3 py-1.5 text-left hover:bg-surface-2 ${item.danger ? "text-need-t" : ""}`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

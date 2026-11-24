"use client";

import { useEffect, useRef, useState } from "react";

export type MenuItem = {
  label: string;
  onSelect: () => void;
  /** 삭제처럼 조심해야 하는 항목은 빨간색으로 */
  danger?: boolean;
  /** 글자색 클래스 (상태 선택지처럼 색으로 구분하는 항목) */
  tone?: string;
  /** 지금 골라져 있는 값이면 앞에 ✓ 표시 */
  checked?: boolean;
  /** 있으면 누를 때 바로 실행하지 않고 이 하위 목록을 펼친다 ("상태 변경 ›" → 필요·예정·완료) */
  submenu?: MenuItem[];
};

/**
 * 줄 끝의 "더보기(⋯)" 메뉴. 상태 변경, 영화 태그, 날짜 옮기기, 다른 날짜에도 쓰기, 삭제 등을 모아 둔다.
 * 아이콘을 줄마다 늘어놓으면 화면이 복잡해져서, 자주 누르는 것(중요)만 밖에 두고 나머지는 여기 넣었다.
 * 하위 목록이 있는 항목("상태 변경")을 누르면 같은 자리에서 목록이 바뀌고, 맨 위 "‹ 뒤로"로 돌아간다.
 */
export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  // 펼쳐 둔 하위 목록 (null = 첫 목록)
  const [sub, setSub] = useState<MenuItem | null>(null);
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
        onClick={() => {
          setOpen((v) => !v);
          setSub(null);
        }}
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
          aria-label={sub ? sub.label : undefined}
          className="absolute top-full right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border border-border-strong bg-surface py-1 shadow-md"
        >
          {sub && (
            <li role="none" className="mb-1 border-b border-border pb-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => setSub(null)}
                className="block w-full px-3 py-1.5 text-left text-label text-text-2 hover:bg-surface-2"
              >
                ‹ {sub.label}
              </button>
            </li>
          )}
          {(sub?.submenu ?? items).map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role={item.checked !== undefined ? "menuitemradio" : "menuitem"}
                aria-checked={item.checked}
                aria-haspopup={item.submenu ? "menu" : undefined}
                onClick={() => {
                  if (item.submenu) {
                    setSub(item);
                    return;
                  }
                  setOpen(false);
                  setSub(null);
                  item.onSelect();
                }}
                className={`flex w-full items-center gap-1.5 px-3 py-1.5 text-left hover:bg-surface-2 ${
                  item.danger ? "text-need-t" : (item.tone ?? "")
                } ${item.checked ? "font-bold" : ""}`}
              >
                {item.checked !== undefined && (
                  <span aria-hidden="true" className="w-3 text-text-2">
                    {item.checked ? "✓" : ""}
                  </span>
                )}
                <span className="flex-1">{item.label}</span>
                {item.submenu && (
                  <span aria-hidden="true" className="text-text-3">
                    ›
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

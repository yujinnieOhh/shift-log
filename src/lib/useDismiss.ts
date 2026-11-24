"use client";

import { useEffect, type RefObject } from "react";

/**
 * 열려 있는 작은 창(드롭다운·메뉴)을 닫는 공통 규칙: 바깥을 누르거나 Esc 를 누르면 닫는다.
 * @param ref 창과 그 창을 여는 버튼을 함께 감싼 요소. 이 안을 누르는 것은 "바깥"이 아니다.
 */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onClose]);
}

"use client";

import { useEffect, useRef } from "react";

type Props = {
  open: boolean;
  /** Esc 나 바깥 클릭으로 닫으려 할 때 */
  onClose: () => void;
  /** 창 제목 요소의 id (화면 낭독기가 창 이름으로 읽는다) */
  labelledBy: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * 화면 가운데 뜨는 창. 브라우저의 <dialog> 를 써서 포커스 가두기·Esc 닫기·뒤 화면 비활성화를 기본으로 얻는다.
 * 어두운 바깥 영역을 누르면 닫힌다.
 */
export function Modal({ open, onClose, labelledBy, className = "", children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // dialog 자체(= 어두운 바깥)를 눌렀을 때만 닫는다. 안쪽 내용 클릭은 무시.
        if (e.target === ref.current) onClose();
      }}
      className={`m-auto rounded-md border border-border bg-surface p-0 text-text shadow-md backdrop:bg-ink/40 ${className}`}
    >
      {/* 열려 있을 때만 내용을 그려서, 열 때마다 입력칸이 처음 상태로 시작하게 한다 */}
      {open && <div className="p-5">{children}</div>}
    </dialog>
  );
}

"use client";

import { useEffect, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  /** 무엇을 지우는지 보여 주는 본문 */
  children: React.ReactNode;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 확인 창. 브라우저의 <dialog> 를 써서 포커스 가두기·Esc 닫기·바깥 비활성화를 기본 동작으로 얻는다.
 * 처음 포커스는 "취소"(안전한 쪽)에 간다.
 */
export function ConfirmDialog({ open, title, children, confirmLabel, busy, error, onConfirm, onCancel }: Props) {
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
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        // Esc: 저장 중이 아니면 닫는다
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-md border border-border bg-surface p-5 text-text shadow-md backdrop:bg-ink/40"
    >
      <h2 id="confirm-title" className="font-point text-title">
        {title}
      </h2>
      <div className="mt-2 text-text-2">{children}</div>
      {error && (
        <p role="alert" className="mt-3 text-label text-need-t">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2 disabled:opacity-50"
        >
          취소
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="h-9 rounded-md bg-need-solid px-4 font-semibold text-white hover:bg-need-t disabled:opacity-50"
        >
          {busy ? "삭제 중…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

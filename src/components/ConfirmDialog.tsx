"use client";

import { useEffect, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  /** 무엇을 지우는지 보여 주는 본문 */
  children: React.ReactNode;
  confirmLabel: string;
  /** 확인 버튼 색: danger = 빨강(지우기, 기본), ink = 검정(그 밖의 동작) */
  confirmTone?: "danger" | "ink";
  /** 처리 중일 때 확인 버튼 글자 (기본 "삭제 중…") */
  busyLabel?: string;
  /** 취소 버튼 글자 (기본 "취소") */
  cancelLabel?: string;
  busy?: boolean;
  error?: string | null;
  /** 없으면 확인 버튼을 그리지 않는다(알리기만 하는 창) */
  onConfirm?: () => void;
  onCancel: () => void;
};

/**
 * 확인 창. 브라우저의 <dialog> 를 써서 포커스 가두기·Esc 닫기·바깥 비활성화를 기본 동작으로 얻는다.
 * 처음 포커스는 "취소"(안전한 쪽)에 간다.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  confirmTone = "danger",
  busyLabel = "삭제 중…",
  cancelLabel = "취소",
  busy,
  error,
  onConfirm,
  onCancel,
}: Props) {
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
      <h2 id="confirm-title" className="text-title font-bold">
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
          {cancelLabel}
        </button>
        {onConfirm && (
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`h-9 rounded-md px-4 font-semibold disabled:opacity-50 ${
              confirmTone === "danger" ? "bg-need-solid text-white hover:bg-need-t" : "bg-ink text-on-ink hover:bg-ink-hover"
            }`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        )}
      </div>
    </dialog>
  );
}

"use client";

import { useState } from "react";
import type { LogEntry } from "@/lib/db/types";
import { toTimeString } from "@/lib/date";
import { useAutosave } from "@/lib/useAutosave";
import { SaveError, SaveIndicator } from "./SaveIndicator";
import { StatusChip } from "./StatusChip";

type Props = {
  entry: LogEntry;
  /** 내용 저장. 실패하면 throw. 넘기지 않으면 읽기 전용 줄이 된다. */
  onSaveContent?: (id: string, content: string) => Promise<void>;
};

/**
 * 일지 한 줄: 작성 시각 · 카테고리 · 내용 · 저장 상태 · 상태 칩.
 * 내용은 클릭하면 그 자리에서 고칠 수 있고, 입력이 멈추면 자동 저장된다.
 */
export function EntryRow({ entry, onSaveContent }: Props) {
  // 화면의 글자는 내가 치고 있는 값(draft)이 기준. 서버에서 돌아온 값으로 덮어쓰지 않는다.
  const [draft, setDraft] = useState(entry.content);
  const [savedContent, setSavedContent] = useState(entry.content);

  const { state, change, flush, discard } = useAutosave(async (value) => {
    await onSaveContent?.(entry.id, value);
    setSavedContent(value);
  });

  const done = entry.status === "done";
  const editable = Boolean(onSaveContent);

  function handleChange(value: string) {
    setDraft(value);
    // 내용을 다 지운 상태는 저장하지 않는다(빈 줄 방지). 포커스가 빠지면 마지막 저장 값으로 되돌린다.
    if (value.trim() === "") discard();
    else change(value);
  }

  function handleBlur() {
    if (draft.trim() === "") {
      setDraft(savedContent);
      discard();
      return;
    }
    if (state === "pending") void flush();
  }

  return (
    <li className="px-3 py-2 odd:bg-surface even:bg-surface-2">
      <div className="flex items-baseline gap-3">
        <time
          dateTime={entry.created_at}
          className="num shrink-0 text-meta text-text-3"
        >
          {toTimeString(entry.created_at)}
        </time>
        <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
          {entry.category}
        </span>

        {editable ? (
          <textarea
            value={draft}
            rows={1}
            aria-label={`${entry.category} 항목 내용 수정`}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={(e) => {
              // Enter = 수정 끝(저장), Shift+Enter = 줄바꿈. 한글 조합 중 Enter 는 무시.
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.blur();
              }
              if (e.key === "Escape") e.currentTarget.blur();
            }}
            className={`-mx-1 min-w-0 flex-1 resize-none field-sizing-content rounded-sm border border-transparent bg-transparent px-1 hover:border-border focus:border-border-strong focus:bg-surface ${
              done ? "text-text-3 line-through" : ""
            }`}
          />
        ) : (
          <p
            className={`min-w-0 flex-1 whitespace-pre-wrap ${done ? "text-text-3 line-through" : ""}`}
          >
            {entry.content}
          </p>
        )}

        {editable && <SaveIndicator state={state} />}
        {entry.status && <StatusChip status={entry.status} />}
      </div>
      {state === "error" && <SaveError onRetry={() => void flush()} />}
    </li>
  );
}

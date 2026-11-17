import type { LogEntry } from "@/lib/db/types";
import { toTimeString } from "@/lib/date";
import { StatusChip } from "./StatusChip";

/** 일지 한 줄: 작성 시각(mono) · 카테고리 · 내용 · 상태 칩. 완료는 취소선. */
export function EntryRow({ entry }: { entry: LogEntry }) {
  const done = entry.status === "done";
  return (
    <li className="flex items-baseline gap-3 px-3 py-2 odd:bg-surface even:bg-surface-2">
      <time dateTime={entry.created_at} className="num shrink-0 text-meta text-text-3">
        {toTimeString(entry.created_at)}
      </time>
      <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
        {entry.category}
      </span>
      <p className={`min-w-0 flex-1 whitespace-pre-wrap ${done ? "text-text-3 line-through" : ""}`}>
        {entry.content}
      </p>
      {entry.status && <StatusChip status={entry.status} />}
    </li>
  );
}

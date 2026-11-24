import type { LogEntry, Status } from "@/lib/db/types";
import { EntryRow } from "./EntryRow";

export type EntryHandlers = {
  onSaveContent?: (id: string, content: string) => Promise<void>;
  onSaveStatus?: (id: string, status: Status | null) => Promise<void>;
  onRequestDelete?: (entry: LogEntry) => void;
  onMove?: (id: string, date: string) => Promise<void>;
  onSaveMovie?: (id: string, movieId: string | null) => Promise<void>;
  onRequestMovie?: (currentId: string | null, onPick: (movieId: string | null) => void) => void;
  movieNames?: Record<string, string>;
};

type Props = EntryHandlers & {
  entries: LogEntry[];
  /** 목록을 통째로 새로 읽었을 때 올라가는 번호. 바뀌면 줄을 새로 만든다. */
  generation?: number;
  /** 줄 맨 앞에 작성 시각 대신 날짜를 보여 준다 (다가오는 일정용) */
  showDate?: boolean;
  today?: string;
  /** 비어 있을 때 보여 줄 문구 */
  emptyText?: string;
  /** 영화 칩 숨기기 (영화 모아보기 화면용) */
  hideMovie?: boolean;
  /** 강조할 줄의 항목 id (주소의 #e-<id> 로 찾아온 경우) */
  highlightId?: string | null;
};

/** 일지 항목 목록. 비어 있으면 안내 문구. */
export function EntryList({
  entries,
  generation = 0,
  showDate,
  today,
  emptyText = "아직 작성된 항목이 없습니다.",
  highlightId,
  hideMovie,
  ...handlers
}: Props) {
  if (entries.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
        {emptyText}
      </p>
    );
  }
  return (
    <ul className="overflow-hidden rounded-md border border-border">
      {entries.map((e) => (
        <EntryRow
          key={`${e.id}:${generation}`}
          entry={e}
          showDate={showDate}
          today={today}
          highlighted={highlightId === e.id}
          hideMovie={hideMovie}
          {...handlers}
        />
      ))}
    </ul>
  );
}

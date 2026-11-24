import type { LogEntry } from "@/lib/db/types";
import { EntryRow, type EntryHandlers } from "./EntryRow";

export type { EntryHandlers };

type Props = EntryHandlers & {
  entries: LogEntry[];
  /** 목록을 통째로 새로 읽었을 때 올라가는 번호. 바뀌면 줄을 새로 만든다. */
  generation?: number;
  /** 줄 맨 앞에 작성 시각 대신 날짜를 보여 준다 (다가오는 일정·영화 모아보기용) */
  showDate?: boolean;
  /** 카테고리 태그를 보여 줄지 (카테고리별 묶음 안에서는 끈다) */
  showCategory?: boolean;
  /** 지금 보고 있는 일지 날짜 */
  viewDate?: string;
  today?: string;
  /** 비어 있을 때 보여 줄 문구 */
  emptyText?: string;
  /** 지금 보고 있는 영화 (영화 모아보기 화면용. EntryRow 의 설명 참고) */
  currentMovieId?: string;
  /** 강조할 줄의 항목 id (주소의 #e-<id> 로 찾아온 경우) */
  highlightId?: string | null;
};

/** 일지 항목 목록. 줄마다 1. 2. 번호가 붙고, 줄 사이는 경계선으로 나눈다(배경은 한 가지 밝은 색). 비어 있으면 안내 문구. */
export function EntryList({
  entries,
  generation = 0,
  showDate,
  showCategory,
  viewDate,
  today,
  emptyText = "아직 작성된 항목이 없습니다.",
  currentMovieId,
  highlightId,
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
    <ul className="divide-y divide-border rounded-md border border-border [&>li:first-child]:rounded-t-md [&>li:last-child]:rounded-b-md">
      {entries.map((e, i) => (
        <EntryRow
          key={`${e.id}:${generation}`}
          entry={e}
          number={i + 1}
          showDate={showDate}
          showCategory={showCategory}
          viewDate={viewDate}
          today={today}
          currentMovieId={currentMovieId}
          highlighted={highlightId === e.id}
          {...handlers}
        />
      ))}
    </ul>
  );
}

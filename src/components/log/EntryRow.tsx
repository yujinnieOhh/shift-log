"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { LogEntry, Status } from "@/lib/db/types";
import { entryHref, formatChangedAt, formatShortDate, relativeDayLabel, toDateTimeString } from "@/lib/date";
import { CalendarIcon, DatePickerButton } from "@/components/DatePickerButton";
import { FilmIcon } from "@/components/movie/MoviePicker";
import { useAutosave, type SaveState } from "@/lib/useAutosave";
import { SaveError, SaveIndicator } from "./SaveIndicator";
import { StatusChip } from "./StatusChip";
import { StatusPicker } from "./StatusPicker";

type Props = {
  entry: LogEntry;
  /** 내용 저장. 실패하면 throw. 넘기지 않으면 내용은 읽기 전용. */
  onSaveContent?: (id: string, content: string) => Promise<void>;
  /** 상태 저장. 실패하면 throw. 넘기지 않으면 상태는 칩으로만 보여 준다. */
  onSaveStatus?: (id: string, status: Status | null) => Promise<void>;
  /** 삭제 요청(확인 창은 부모가 띄운다). 넘기지 않으면 삭제 버튼이 없다. */
  onRequestDelete?: (entry: LogEntry) => void;
  /** 다른 날짜 일지로 옮기기. 실패하면 throw. 넘기지 않으면 옮기기 버튼이 없다. */
  onMove?: (id: string, date: string) => Promise<void>;
  /** 영화 태그 저장(null = 태그 떼기). 실패하면 throw. */
  onSaveMovie?: (id: string, movieId: string | null) => Promise<void>;
  /** 영화 선택 창을 열어 달라고 요청한다. 넘기지 않으면 영화 태그는 이름만 보여 준다. */
  onRequestMovie?: (currentId: string | null, onPick: (movieId: string | null) => void) => void;
  /** 영화 id → 이름 */
  movieNames?: Record<string, string>;
  /** true 면 맨 앞에 작성 시각 대신 "이 항목이 달린 날짜"를 보여 준다 (다가오는 일정 목록용). */
  showDate?: boolean;
  /** 오늘 날짜(KST). "3일 후" 같은 표시와 날짜 링크에 쓴다. */
  today?: string;
  /** 검색 결과 등에서 이 줄을 찾아온 경우: 화면 가운데로 스크롤하고 테두리로 강조한다. */
  highlighted?: boolean;
};

/** 여러 저장(내용·상태·날짜) 중 가장 급한 쪽을 줄의 저장 상태로 보여 준다. */
const PRIORITY: SaveState[] = ["error", "saving", "pending", "saved", "idle"];
const worst = (a: SaveState, b: SaveState) => (PRIORITY.indexOf(a) <= PRIORITY.indexOf(b) ? a : b);

/**
 * 일지 한 줄: 작성 시각(또는 날짜) · 카테고리 · 내용 · 저장 상태 · 상태 변경 시각 · 상태 버튼 · 옮기기 · 삭제.
 * 내용은 클릭하면 그 자리에서 고칠 수 있고, 입력이 멈추면 자동 저장된다. 상태·날짜는 누르는 즉시 저장된다.
 * 일지 화면, 다가오는 일정, 영화 모아보기가 모두 이 한 컴포넌트를 써서 수정·저장 동작이 어디서나 같다.
 */
export function EntryRow({
  entry,
  onSaveContent,
  onSaveStatus,
  onRequestDelete,
  onMove,
  onSaveMovie,
  onRequestMovie,
  movieNames,
  showDate = false,
  today,
  highlighted = false,
}: Props) {
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) rowRef.current?.scrollIntoView({ block: "center" });
  }, [highlighted]);

  // 화면에 보이는 값은 내가 방금 입력한 값이 기준. 저장 응답으로 덮어쓰지 않는다.
  const [draft, setDraft] = useState(entry.content);
  const [savedContent, setSavedContent] = useState(entry.content);
  const [status, setStatus] = useState<Status | null>(entry.status);

  const content = useAutosave(async (value) => {
    await onSaveContent?.(entry.id, value);
    setSavedContent(value);
  });

  // 상태도 같은 저장 규칙(한 번에 한 요청·최신 값만·실패 시 재시도)을 쓴다. 기다림 없이(0ms) 바로 보낸다.
  // 훅이 문자열을 다루므로 "상태 없음"은 빈 문자열로 주고받는다.
  const statusSave = useAutosave(async (value) => {
    await onSaveStatus?.(entry.id, (value || null) as Status | null);
  }, 0);

  // 날짜 옮기기도 같은 저장 규칙. 성공하면 부모가 목록을 갱신해 이 줄은 새 날짜 쪽으로 옮겨 간다.
  const moveSave = useAutosave(async (value) => {
    await onMove?.(entry.id, value);
  }, 0);

  // 영화 태그도 같은 저장 규칙. "태그 없음"은 빈 문자열로 주고받는다.
  const [movieId, setMovieId] = useState<string | null>(entry.movie_id);
  const movieSave = useAutosave(async (value) => {
    await onSaveMovie?.(entry.id, value || null);
  }, 0);
  const movieName = movieId ? movieNames?.[movieId] : undefined;

  function pickMovie(next: string | null) {
    if (next === movieId) return;
    setMovieId(next);
    movieSave.change(next ?? "");
  }

  const done = status === "done";
  const saveState = worst(worst(worst(content.state, statusSave.state), moveSave.state), movieSave.state);
  // 저장이 끝난 상태에 대해서만 시각을 보여 준다(누른 직후에는 아직 서버 시각이 없다).
  const changedAt =
    status && entry.status === status && entry.status_changed_at
      ? formatChangedAt(entry.status_changed_at, entry.entry_date)
      : null;

  function handleChange(value: string) {
    setDraft(value);
    // 내용을 다 지운 상태는 저장하지 않는다(빈 줄 방지). 포커스가 빠지면 마지막 저장 값으로 되돌린다.
    if (value.trim() === "") content.discard();
    else content.change(value);
  }

  function handleBlur() {
    if (draft.trim() === "") {
      setDraft(savedContent);
      content.discard();
      return;
    }
    if (content.state === "pending") void content.flush();
  }

  function handleStatus(next: Status | null) {
    setStatus(next);
    statusSave.change(next ?? "");
  }

  // 작성 시각에 마우스를 올리면 작성·마지막 변경 시각을 날짜까지 보여 준다.
  // updated_at 은 내용이든 상태든 어느 칸이 바뀌어도 갱신되는 "마지막 변경" 시각이다.
  const changed = entry.updated_at !== entry.created_at;
  const timeTitle = changed
    ? `작성 ${toDateTimeString(entry.created_at)} · 마지막 변경 ${toDateTimeString(entry.updated_at)}`
    : `작성 ${toDateTimeString(entry.created_at)}`;

  function requestDelete() {
    // 아직 안 보낸 내용 수정은 버린다(곧 지울 줄에 저장을 시도하지 않게). 화면의 글자를 그대로 확인 창에 보여 준다.
    content.discard();
    onRequestDelete?.({ ...entry, content: draft.trim() || savedContent, status });
  }

  function retry() {
    void content.flush();
    void statusSave.flush();
    void moveSave.flush();
    void movieSave.flush();
  }

  return (
    <li
      ref={rowRef}
      id={`e-${entry.id}`}
      className={`px-3 py-2 odd:bg-surface even:bg-surface-2 ${
        highlighted ? "relative z-10 outline-2 -outline-offset-2 outline-warn-solid" : ""
      }`}
    >
      <div className="flex items-baseline gap-3">
        {showDate ? (
          <span className="flex w-28 shrink-0 items-baseline gap-1.5" title={timeTitle}>
            <Link
              href={entryHref(entry, today)}
              title="이 날짜 일지 열기"
              className="num text-label font-semibold text-plan-t hover:underline"
            >
              {formatShortDate(entry.entry_date, today)}
            </Link>
            <span className="text-meta text-text-3">{relativeDayLabel(entry.entry_date, today)}</span>
          </span>
        ) : (
          <time dateTime={entry.created_at} title={timeTitle} className="num shrink-0 text-meta text-text-3">
            {/* 다른 날 미리 써 둔 항목(예정 일정)은 작성 날짜까지 보여 준다: "11/19 23:50" */}
            {formatChangedAt(entry.created_at, entry.entry_date)}
          </time>
        )}
        <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
          {entry.category}
        </span>

        {movieName &&
          (onRequestMovie ? (
            <button
              type="button"
              onClick={() => onRequestMovie(movieId, pickMovie)}
              title="영화 태그 바꾸기"
              className="inline-flex shrink-0 items-center gap-1 self-center rounded-sm bg-ink px-1.5 py-0.5 text-label font-semibold text-on-ink hover:bg-ink-hover"
            >
              <FilmIcon size={12} />
              {movieName}
            </button>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 self-center rounded-sm bg-ink px-1.5 py-0.5 text-label font-semibold text-on-ink">
              <FilmIcon size={12} />
              {movieName}
            </span>
          ))}

        {onSaveContent ? (
          <textarea
            value={draft}
            rows={1}
            aria-label={`${entry.category} 항목 내용 수정`}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={(e) => {
              // Enter = 수정 끝(저장), Shift+Enter = 줄바꿈. 한글 조합 중 Enter 는 무시.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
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
          <p className={`min-w-0 flex-1 whitespace-pre-wrap ${done ? "text-text-3 line-through" : ""}`}>
            {entry.content}
          </p>
        )}

        {(onSaveContent || onSaveStatus) && <SaveIndicator state={saveState} />}

        {changedAt && (
          <time
            dateTime={entry.status_changed_at ?? undefined}
            title="상태를 바꾼 시각"
            aria-label={`상태 변경 시각 ${changedAt}`}
            className="num shrink-0 text-meta text-text-3"
          >
            {changedAt}
          </time>
        )}

        {onSaveStatus ? (
          <StatusPicker value={status} onChange={handleStatus} />
        ) : (
          status && <StatusChip status={status} />
        )}

        {onRequestMovie && !movieName && (
          <button
            type="button"
            onClick={() => onRequestMovie(movieId, pickMovie)}
            aria-label={`${entry.category} 항목에 영화 태그 달기`}
            title="영화 태그 달기"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center self-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
          >
            <FilmIcon />
          </button>
        )}

        {onMove && (
          <DatePickerButton
            value={entry.entry_date}
            onChange={(picked) => {
              if (picked !== entry.entry_date) moveSave.change(picked);
            }}
            label={`${entry.category} 항목을 다른 날짜로 옮기기`}
            className="inline-flex h-6 w-6 items-center justify-center self-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
          >
            <CalendarIcon size={14} />
          </DatePickerButton>
        )}

        {onRequestDelete && (
          <button
            type="button"
            onClick={requestDelete}
            aria-label={`${entry.category} 항목 삭제`}
            title="삭제"
            className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center self-center rounded-sm text-text-3 hover:bg-need-bg hover:text-need-t"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8M6.8 7v4M9.2 7v4"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
      </div>
      {saveState === "error" && <SaveError onRetry={retry} />}
    </li>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { STATUS_LABEL, type LogEntry, type Status } from "@/lib/db/types";
import { entryHref, formatShortDate, relativeDayLabel } from "@/lib/date";
import { useAutosave, type SaveState } from "@/lib/useAutosave";
import { MovieTags } from "./MovieTags";
import { RowMenu, type MenuItem } from "./RowMenu";
import { SaveError, SaveIndicator } from "./SaveIndicator";
import { STATUS_TONE, STATUSES, StatusField, StatusText } from "./StatusText";

/** 줄에서 일어나는 저장·요청을 부모(화면)에게 넘기는 함수 묶음. 넘기지 않은 기능은 그 줄에서 보이지 않는다. */
export type EntryHandlers = {
  /** 내용 저장. 실패하면 throw. */
  onSaveContent?: (id: string, content: string) => Promise<void>;
  /** 상태 저장(null = 상태 없음). 실패하면 throw. */
  onSaveStatus?: (id: string, status: Status | null) => Promise<void>;
  /** 카테고리 저장. 실패하면 throw. categories 와 함께 넘기면 더보기 메뉴에 "카테고리 변경"이 생긴다. */
  onSaveCategory?: (id: string, category: string) => Promise<void>;
  /** 고를 수 있는 카테고리 이름 (버튼 순서) */
  categories?: string[];
  /** 영화 태그 저장(빈 배열 = 태그 없음). 실패하면 throw. */
  onSaveMovies?: (id: string, movieIds: string[]) => Promise<void>;
  /** 중요 표시 켜기/끄기. 실패하면 throw. */
  onSaveImportant?: (id: string, important: boolean) => Promise<void>;
  /** 영화 선택 창을 열어 달라고 요청한다. 고르고 "적용"하면 onPick 이 불린다. */
  onRequestMovie?: (currentIds: string[], onPick: (movieIds: string[]) => void) => void;
  /** 삭제 요청 (확인 창은 부모가 띄운다) */
  onRequestDelete?: (entry: LogEntry) => void;
  /** 날짜 관련 요청: "move" = 다른 날짜로 옮기기, "copy" = 다른 날짜에도 쓰기(복사본) */
  onRequestDate?: (entry: LogEntry, mode: "move" | "copy") => void;
  /** 영화 id → 이름 */
  movieNames?: Record<string, string>;
};

type Props = EntryHandlers & {
  entry: LogEntry;
  /** 묶음 안에서 몇 번째 줄인지 (1부터). 줄 맨 앞에 "1." 처럼 붙는다. */
  number?: number;
  /** true 면 번호 뒤에 "이 항목이 달린 날짜"를 보여 준다 (다가오는 일정·영화 모아보기용). */
  showDate?: boolean;
  /** 카테고리 태그를 보여 줄지. 카테고리별로 묶은 목록에서는 묶음 제목이 있으니 끈다. */
  showCategory?: boolean;
  /** 지금 보고 있는 일지 날짜. 다른 날 쓴 항목(중요로 떠 있는 항목)에는 그 날짜를 작게 붙여 준다. */
  viewDate?: string;
  /** 오늘 날짜(KST). "3일 후" 같은 표시와 날짜 링크에 쓴다. */
  today?: string;
  /**
   * 지금 보고 있는 영화 (영화 모아보기 화면에서만 넘긴다).
   * 그 영화 하나만 달린 줄은 태그를 숨긴다(모든 줄이 그 영화라 반복이 된다).
   * 다른 영화도 함께 달린 줄은 지금 영화까지 포함해 "관련영화 n개"로 센다.
   */
  currentMovieId?: string;
  /** 검색 결과 등에서 이 줄을 찾아온 경우: 화면 가운데로 스크롤하고 테두리로 강조한다. */
  highlighted?: boolean;
};

/** 여러 저장 중 가장 급한 쪽을 줄의 저장 상태로 보여 준다. */
const PRIORITY: SaveState[] = ["error", "saving", "pending", "saved", "idle"];
const worst = (...states: SaveState[]) =>
  states.reduce((a, b) => (PRIORITY.indexOf(a) <= PRIORITY.indexOf(b) ? a : b), "idle" as SaveState);

/**
 * 일지 한 줄: 번호 · (날짜) · 카테고리 · 내용(+ 끝에 상태 낱말) · 저장 상태 · 영화 태그 · 중요 · 더보기.
 * 내용은 클릭하면 그 자리에서 고칠 수 있고 입력이 멈추면 자동 저장된다.
 * 상태는 따로 칩으로 보이지 않고 내용 끝에 색 낱말로 붙는다("… 확인 **필요**"). 바꾸는 곳은 더보기(⋯) › 상태 변경.
 * 상태·중요·영화 태그는 바꾸는 즉시 저장된다.
 * 일지 화면, 다가오는 일정, 영화 모아보기가 모두 이 한 컴포넌트를 써서 수정·저장 동작이 어디서나 같다.
 */
export function EntryRow({
  entry,
  number,
  onSaveContent,
  onSaveStatus,
  onSaveCategory,
  categories,
  onSaveMovies,
  onSaveImportant,
  onRequestMovie,
  onRequestDelete,
  onRequestDate,
  movieNames,
  showDate = false,
  showCategory = true,
  viewDate,
  today,
  currentMovieId,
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
  const [category, setCategory] = useState(entry.category);
  const [movieIds, setMovieIds] = useState<string[]>(entry.movie_ids);
  const [important, setImportant] = useState(entry.is_important);

  const content = useAutosave(async (value) => {
    await onSaveContent?.(entry.id, value);
    setSavedContent(value);
  });
  // 아래 저장들도 같은 규칙(한 번에 한 요청·최신 값만·실패 시 재시도)을 쓴다. 기다림 없이(0ms) 바로 보낸다.
  // 훅이 문자열을 다루므로 값은 문자열로 바꿔 주고받는다.
  const statusSave = useAutosave(async (value) => {
    await onSaveStatus?.(entry.id, (value || null) as Status | null);
  }, 0);
  const categorySave = useAutosave(async (value) => {
    await onSaveCategory?.(entry.id, value);
  }, 0);
  const movieSave = useAutosave(async (value) => {
    await onSaveMovies?.(entry.id, value ? value.split(",") : []);
  }, 0);
  const importantSave = useAutosave(async (value) => {
    await onSaveImportant?.(entry.id, value === "1");
  }, 0);

  const done = status === "done";
  const saveState = worst(content.state, statusSave.state, categorySave.state, movieSave.state, importantSave.state);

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
    if (next === status) return;
    setStatus(next);
    statusSave.change(next ?? "");
  }

  async function handleCategory(next: string) {
    if (next === category) return;
    // 카테고리가 바뀌면 줄이 다른 묶음으로 옮겨 가며 새로 그려진다.
    // 고치던 내용이 아직 안 보내졌으면 먼저 저장해서, 옮겨 간 줄에 옛 내용이 보이지 않게 한다.
    if (content.state === "pending") await content.flush();
    setCategory(next);
    categorySave.change(next);
  }

  function pickMovies(next: string[]) {
    setMovieIds(next);
    movieSave.change(next.join(","));
  }

  function toggleImportant() {
    const next = !important;
    setImportant(next);
    importantSave.change(next ? "1" : "0");
  }

  /** 지금 화면에 보이는 값 그대로의 항목 (확인 창·복사에 쓴다) */
  const current = (): LogEntry => ({
    ...entry,
    content: draft.trim() || savedContent,
    status,
    category,
    movie_ids: movieIds,
    is_important: important,
  });

  function retry() {
    void content.flush();
    void statusSave.flush();
    void categorySave.flush();
    void movieSave.flush();
    void importantSave.flush();
  }

  const menu: MenuItem[] = [];
  if (onSaveStatus) {
    // 상태 변경 › 필요 · 예정 · 완료 (· 상태 없음). 고른 상태는 내용 끝에 색 낱말로 붙는다.
    const options: MenuItem[] = STATUSES.map((s) => ({
      label: STATUS_LABEL[s],
      tone: STATUS_TONE[s],
      checked: status === s,
      onSelect: () => handleStatus(s),
    }));
    if (status) options.push({ label: "상태 없음", tone: "text-text-2", checked: false, onSelect: () => handleStatus(null) });
    menu.push({ label: "상태 변경", onSelect: () => {}, submenu: options });
  }
  if (onSaveCategory && categories && categories.length > 0) {
    // 카테고리 변경 › 운영 · 매점 · 영사 … (직접 입력으로 만든 카테고리면 그것도 맨 끝에 체크된 채로 보인다)
    const names = categories.includes(category) ? categories : [...categories, category];
    menu.push({
      label: "카테고리 변경",
      onSelect: () => {},
      submenu: names.map((name) => ({ label: name, checked: name === category, onSelect: () => void handleCategory(name) })),
    });
  }
  if (onRequestMovie) menu.push({ label: "영화 태그", onSelect: () => onRequestMovie(movieIds, pickMovies) });
  if (onRequestDate) {
    menu.push({ label: "다른 날짜에도 쓰기", onSelect: () => onRequestDate(current(), "copy") });
    menu.push({ label: "다른 날짜로 옮기기", onSelect: () => onRequestDate(current(), "move") });
  }
  if (onRequestDelete) {
    menu.push({
      label: "삭제",
      danger: true,
      onSelect: () => {
        // 아직 안 보낸 내용 수정은 버린다(곧 지울 줄에 저장을 시도하지 않게).
        content.discard();
        onRequestDelete(current());
      },
    });
  }

  const knownMovies = movieIds.filter((id) => movieNames?.[id]);
  const onlyCurrent = knownMovies.length === 1 && knownMovies[0] === currentMovieId;
  const shownMovies = onlyCurrent ? [] : knownMovies;

  // 중요로 떠 있는 항목처럼 보고 있는 날짜와 다른 날 쓴 항목은, 어느 날 쓴 것인지 날짜만 작게 붙인다.
  const fromOtherDay = !showDate && viewDate && entry.entry_date !== viewDate;

  return (
    <li
      ref={rowRef}
      id={`e-${entry.id}`}
      className={`bg-surface px-3 py-2 ${highlighted ? "relative z-10 outline-2 -outline-offset-2 outline-warn-solid" : ""}`}
    >
      <div className="flex items-baseline gap-2">
        {number !== undefined && (
          <span className="num w-6 shrink-0 text-right text-label text-text-3" aria-hidden="true">
            {number}.
          </span>
        )}

        {showDate && (
          <span className="flex w-28 shrink-0 items-baseline gap-1.5">
            <Link
              href={entryHref(entry, today)}
              title="이 날짜 일지 열기"
              className="num text-label font-semibold text-plan-t hover:underline"
            >
              {formatShortDate(entry.entry_date, today)}
            </Link>
            <span className="text-meta text-text-3">{relativeDayLabel(entry.entry_date, today)}</span>
          </span>
        )}
        {fromOtherDay && (
          <Link
            href={entryHref(entry, today)}
            title="이 항목을 쓴 날짜 일지 열기"
            className="num shrink-0 text-meta text-text-3 hover:text-text hover:underline"
          >
            {formatShortDate(entry.entry_date, today)}
          </Link>
        )}

        {showCategory && (
          <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
            {category}
          </span>
        )}

        {onSaveContent ? (
          <StatusField
            value={draft}
            status={status}
            dim={done}
            rows={1}
            aria-label={`${category} 항목 내용 수정`}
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
            className="-mx-1 min-w-0 flex-1"
            boxClassName="rounded-sm border border-transparent px-1 hover:border-border focus:border-border-strong"
          />
        ) : (
          <StatusText text={entry.content} status={status} />
        )}

        {onSaveContent && <SaveIndicator state={saveState} />}

        {/* 영화 태그는 오른쪽, 중요·더보기 바로 앞 */}
        <MovieTags movies={shownMovies.map((id) => ({ id, name: movieNames?.[id] ?? "" }))} />

        {onSaveImportant && (
          <button
            type="button"
            onClick={toggleImportant}
            aria-pressed={important}
            aria-label={`${category} 항목 중요 표시`}
            title={important ? "중요 해제 (내일부터 매일 일지에 나오지 않습니다)" : "중요로 표시 (해제할 때까지 매일 일지 맨 위에 나옵니다)"}
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center self-center rounded-sm ${
              important ? "text-warn-solid hover:bg-warn-bg" : "text-text-3 hover:bg-surface-2 hover:text-text"
            }`}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill={important ? "currentColor" : "none"} aria-hidden="true">
              <path
                d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6L8 1.8z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        {menu.length > 0 && <RowMenu label={`${category} 항목 더보기`} items={menu} />}
      </div>
      {saveState === "error" && <SaveError onRetry={retry} />}
    </li>
  );
}

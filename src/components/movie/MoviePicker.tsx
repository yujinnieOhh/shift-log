"use client";

import { useState } from "react";
import type { Movie } from "@/lib/db/types";
import { cleanMovieName, movieKey } from "@/lib/db/movies";
import { Modal } from "@/components/Modal";

type Props = {
  open: boolean;
  movies: Movie[];
  /** 지금 달려 있는 영화 id (없으면 null) */
  currentId: string | null;
  /** 영화를 골랐을 때(null = 태그 없음) */
  onPick: (movieId: string | null) => void;
  /** 새 영화를 목록에 추가하고 그 영화를 돌려준다. 실패하면 throw. */
  onCreate: (name: string) => Promise<Movie>;
  onClose: () => void;
};

/**
 * 영화 태그 선택 창.
 * 영화 이름은 직접 타이핑해 붙이지 않고 목록에서 고른다. 표기가 갈리면("암살자들" / "암살자(들)") 모아보기가 깨지기 때문.
 * 목록에 없으면 이 창에서 바로 새 영화로 추가하고 곧바로 선택된다.
 */
export function MoviePicker({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="movie-picker-title" className="w-[min(28rem,calc(100vw-2rem))]">
      <PickerBody onClose={onClose} {...rest} />
    </Modal>
  );
}

function PickerBody({ movies, currentId, onPick, onCreate, onClose }: Omit<Props, "open">) {
  const [query, setQuery] = useState("");
  const [showEnded, setShowEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = movieKey(query);
  const matches = (m: Movie) => key === "" || movieKey(m.name).includes(key);
  const active = movies.filter((m) => m.is_active && matches(m));
  const ended = movies.filter((m) => !m.is_active && matches(m));
  // 띄어쓰기·대소문자만 다른 이름이 이미 있으면 "새로 추가" 대신 그 영화를 고르게 한다.
  const same = key ? movies.find((m) => movieKey(m.name) === key) : undefined;
  const canCreate = key !== "" && !same;
  // 검색 중이면 종영 영화도 바로 보여 준다(이미 있는 영화를 또 추가하지 않게).
  const endedOpen = showEnded || key !== "";

  async function create() {
    if (busy || !canCreate) return;
    setBusy(true);
    setError(null);
    try {
      const movie = await onCreate(cleanMovieName(query));
      onPick(movie.id);
    } catch {
      setError("영화를 추가하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  function handleEnter() {
    if (same) onPick(same.id);
    else if (active.length === 1 && ended.length === 0) onPick(active[0].id);
    else if (canCreate) void create();
  }

  const item = (m: Movie) => (
    <li key={m.id}>
      <button
        type="button"
        onClick={() => onPick(m.id)}
        aria-current={m.id === currentId ? "true" : undefined}
        className={`flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-surface-2 ${
          m.id === currentId ? "bg-surface-2 font-semibold" : ""
        }`}
      >
        <span>{m.name}</span>
        {m.id === currentId && <span className="text-label text-text-3">지금 태그</span>}
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-3">
      <h2 id="movie-picker-title" className="text-title font-bold">
        영화 태그
      </h2>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            handleEnter();
          }
        }}
        autoFocus
        placeholder="영화 이름으로 찾기 · 없으면 새로 추가"
        aria-label="영화 이름 찾기"
        autoComplete="off"
        className="h-9 rounded-md border border-border-strong bg-surface px-3 placeholder:text-text-3"
      />

      <div className="max-h-64 overflow-y-auto rounded-md border border-border p-1">
        {movies.length === 0 && (
          <p className="px-2 py-3 text-text-3">아직 등록된 영화가 없습니다. 위에 영화 이름을 입력해 추가하세요.</p>
        )}
        {movies.length > 0 && active.length === 0 && ended.length === 0 && (
          <p className="px-2 py-3 text-text-3">‘{query}’ 와 맞는 영화가 없습니다.</p>
        )}

        {active.length > 0 && (
          <>
            <p className="px-2 pt-1 text-label font-semibold text-text-3">상영 중</p>
            <ul>{active.map(item)}</ul>
          </>
        )}

        {ended.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowEnded((v) => !v)}
              aria-expanded={endedOpen}
              className="mt-1 w-full rounded-sm px-2 py-1 text-left text-label font-semibold text-text-3 hover:bg-surface-2"
            >
              종영 {ended.length}편 {endedOpen ? "접기" : "보기"}
            </button>
            {endedOpen && <ul>{ended.map(item)}</ul>}
          </>
        )}
      </div>

      {canCreate && (
        <button
          type="button"
          onClick={create}
          disabled={busy}
          className="rounded-md border border-dashed border-border-strong px-3 py-2 text-left font-medium hover:bg-surface-2 disabled:opacity-50"
        >
          {busy ? "추가하는 중…" : `＋ ‘${cleanMovieName(query)}’ 새 영화로 추가`}
        </button>
      )}

      {error && (
        <p role="alert" className="text-label text-need-t">
          {error}
        </p>
      )}

      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={() => onPick(null)}
          disabled={currentId === null}
          className="h-9 rounded-md border border-border-strong px-3 font-medium hover:bg-surface-2 disabled:opacity-40"
        >
          태그 떼기
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-md border border-border-strong px-4 font-medium hover:bg-surface-2"
        >
          닫기
        </button>
      </div>
    </div>
  );
}

/** 영화(필름) 아이콘 */
export function FilmIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5 2.5v11M11 2.5v11M2 6h3M2 10h3M11 6h3M11 10h3" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

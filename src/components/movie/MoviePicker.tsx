"use client";

import { useState } from "react";
import type { Movie } from "@/lib/db/types";
import { cleanMovieName, movieKey, movieStatus } from "@/lib/db/movies";
import { Modal } from "@/components/Modal";

type Props = {
  open: boolean;
  movies: Movie[];
  /** 오늘 (KST). 종영인지 가르는 데 쓴다 */
  today: string;
  /** 지금 달려 있는 영화 id 목록 */
  currentIds: string[];
  /** "적용"을 눌렀을 때: 고른 영화 id 목록 (빈 배열 = 태그 없음) */
  onPick: (movieIds: string[]) => void;
  /** 새 영화를 목록에 추가하고 그 영화를 돌려준다. 실패하면 throw. */
  onCreate: (name: string) => Promise<Movie>;
  onClose: () => void;
};

/**
 * 영화 태그 선택 창. 한 항목에 영화를 여러 편 달 수 있어서 체크로 고르고 "적용"을 누른다.
 * 영화 이름은 직접 타이핑해 붙이지 않고 목록에서 고른다. 표기가 갈리면("암살자들" / "암살자(들)") 모아보기가 깨지기 때문.
 * 목록에 없으면 이 창에서 바로 새 영화로 추가하고, 추가한 영화는 곧바로 체크된다.
 */
export function MoviePicker({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="movie-picker-title" className="w-[min(28rem,calc(100vw-2rem))]">
      <PickerBody onClose={onClose} {...rest} />
    </Modal>
  );
}

function PickerBody({ movies, today, currentIds, onPick, onCreate, onClose }: Omit<Props, "open">) {
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<string>>(() => new Set(currentIds));
  const [showEnded, setShowEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = movieKey(query);
  const matches = (m: Movie) => key === "" || movieKey(m.name).includes(key);
  // 상영중·차주종영·차주개봉은 위, 종영은 접어서 아래 (개봉 전 영화에도 포스터 입고 같은 기록을 달 수 있다)
  const isEnded = (m: Movie) => movieStatus(m, today) === "ended";
  const active = movies.filter((m) => !isEnded(m) && matches(m));
  const ended = movies.filter((m) => isEnded(m) && matches(m));
  // 띄어쓰기·대소문자만 다른 이름이 이미 있으면 "새로 추가" 대신 그 영화를 고르게 한다.
  const same = key ? movies.find((m) => movieKey(m.name) === key) : undefined;
  const canCreate = key !== "" && !same;
  // 검색 중이거나, 종영 영화가 이미 체크돼 있으면 종영 목록도 펼쳐 보여 준다.
  const endedOpen = showEnded || key !== "" || ended.some((m) => checked.has(m.id));

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function create() {
    if (busy || !canCreate) return;
    setBusy(true);
    setError(null);
    try {
      const movie = await onCreate(cleanMovieName(query));
      setChecked((prev) => new Set(prev).add(movie.id));
      setQuery("");
    } catch {
      setError("영화를 추가하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function handleEnter() {
    if (same) {
      // 이미 있는 영화 이름을 그대로 쳤으면 그 영화를 체크하고 검색어를 비운다
      setChecked((prev) => new Set(prev).add(same.id));
      setQuery("");
    } else if (canCreate) void create();
  }

  const item = (m: Movie) => (
    <li key={m.id}>
      <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-surface-2">
        <input
          type="checkbox"
          checked={checked.has(m.id)}
          onChange={() => toggle(m.id)}
          className="h-4 w-4 accent-ink"
        />
        <span className={checked.has(m.id) ? "font-semibold" : ""}>{m.name}</span>
      </label>
    </li>
  );

  // 체크한 영화를 목록 순서(이름순)대로 돌려준다
  const picked = movies.filter((m) => checked.has(m.id));

  return (
    <div className="flex flex-col gap-3">
      <h2 id="movie-picker-title" className="text-title font-bold">
        영화 태그 <span className="text-label font-normal text-text-3">여러 편을 고를 수 있습니다</span>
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
            <p className="px-2 pt-1 text-label font-semibold text-text-3">상영중 · 차주개봉</p>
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

      <p aria-live="polite" className="rounded-sm bg-surface-2 px-2 py-1.5 text-label">
        {picked.length === 0 ? (
          <span className="text-text-3">고른 영화 없음 (태그를 달지 않습니다)</span>
        ) : (
          <>
            <span className="text-text-3">고른 영화 </span>
            <span className="font-semibold">{picked.map((m) => m.name).join(" · ")}</span>
          </>
        )}
      </p>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2"
        >
          취소
        </button>
        <button
          type="button"
          onClick={() => onPick(picked.map((m) => m.id))}
          className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover"
        >
          적용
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

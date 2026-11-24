"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import { FilmIcon } from "@/components/movie/MoviePicker";

const chip =
  "inline-flex shrink-0 items-center gap-1 rounded-sm bg-ink px-1.5 py-0.5 text-label font-semibold text-on-ink hover:bg-ink-hover";

/**
 * 줄의 영화 태그.
 * - 한 편이면 영화 이름 칩 하나 (누르면 그 영화의 기록 모아보기로).
 * - 여러 편이면 "관련영화 n개" 버튼 하나로 묶는다. 마우스를 올리거나 누르면 영화 목록이 펼쳐진다.
 *   칩이 여러 개 늘어서면 내용 칸이 좁아져서, 줄에는 개수만 두고 목록은 필요할 때 보여 준다.
 */
export function MovieTags({ movies }: { movies: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrapRef, open, close);

  if (movies.length === 0) return null;

  if (movies.length === 1) {
    const [movie] = movies;
    return (
      <Link href={`/movies/${movie.id}`} title={`${movie.name} 기록 모아보기`} className={`${chip} self-center`}>
        <FilmIcon size={12} />
        {movie.name}
      </Link>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="relative shrink-0 self-center"
      // 마우스를 올리면 열고, 버튼과 목록을 모두 벗어나면 닫는다
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      // 키보드: 목록 안의 링크에서 Tab 으로 바깥으로 나가면 닫는다
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        type="button"
        // 터치·키보드에서는 눌러서 연다
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="true"
        className={chip}
      >
        <FilmIcon size={12} />
        관련영화 <span className="num">{movies.length}</span>개
      </button>

      {open && (
        // pt-1: 버튼과 목록 사이에 틈이 없어야 마우스를 옮기는 동안 닫히지 않는다
        <div className="absolute top-full right-0 z-20 pt-1">
          <ul
            aria-label="태그된 영화"
            className="flex w-max max-w-64 flex-col rounded-md border border-border-strong bg-surface py-1 shadow-md"
          >
            {movies.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/movies/${m.id}`}
                  title={`${m.name} 기록 모아보기`}
                  className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-surface-2"
                >
                  <FilmIcon size={12} />
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

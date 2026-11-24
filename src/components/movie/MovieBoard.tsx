"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { listEntriesByMovie } from "@/lib/db/entries";
import { setMovieActive } from "@/lib/db/movies";
import type { LogEntry, Movie } from "@/lib/db/types";
import { EntryList } from "@/components/log/EntryList";
import { useEntryBoard } from "@/components/log/useEntryBoard";

type Props = {
  movie: Movie;
  initialEntries: LogEntry[];
  initialMovies: Movie[];
  today: string;
};

const byDateThenCreated = (a: LogEntry, b: LogEntry) =>
  a.entry_date.localeCompare(b.entry_date) || a.created_at.localeCompare(b.created_at);

/**
 * 영화별 모아보기. 이 영화 태그가 달린 일지 항목을 날짜순으로 보여 준다.
 *
 * 영화 메모를 따로 저장하지 않는다. 여기 보이는 줄은 일지에 있는 바로 그 항목이고,
 * 일지 화면과 같은 처리(useEntryBoard)를 쓰므로 여기서 상태·내용을 바꾸면 일지에서도 바뀐 것으로 보인다.
 */
export function MovieBoard({ movie, initialEntries, initialMovies, today }: Props) {
  const { supabase, all, generation, handlers, dialogs, notice } = useEntryBoard({
    initialEntries,
    initialMovies,
    today,
    reload: (client) => listEntriesByMovie(client, movie.id),
  });

  // 이 화면에서 태그를 다른 영화로 바꾸거나 떼면 그 줄은 여기서 빠진다.
  const entries = useMemo(() => all.filter((e) => e.movie_ids.includes(movie.id)).sort(byDateThenCreated), [all, movie.id]);
  const needCount = entries.filter((e) => e.status === "need").length;

  const [active, setActive] = useState(movie.is_active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleActive() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await setMovieActive(supabase, movie.id, !active);
      setActive(saved.is_active);
    } catch {
      setError("바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/movies" className="text-label text-text-2 hover:text-text hover:underline">
          ← 영화 목록
        </Link>
      </div>

      <header className="flex flex-wrap items-center gap-2">
        <h1 className="font-point text-title">{movie.name}</h1>
        <span
          className={`rounded-pill px-2 py-0.5 text-label font-semibold ${
            active ? "bg-ink text-on-ink" : "border border-border-strong text-text-2"
          }`}
        >
          {active ? "상영 중" : "종영"}
        </span>
        {needCount > 0 && (
          <span className="rounded-pill border border-need-bd bg-need-bg px-2 py-0.5 text-label font-semibold text-need-t">
            미해결 <span className="num">{needCount}</span>
          </span>
        )}
        <span className="text-label text-text-3">
          기록 <span className="num">{entries.length}</span>건
        </span>

        <button
          type="button"
          onClick={toggleActive}
          disabled={busy}
          className="ml-auto h-8 rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2 disabled:opacity-50"
        >
          {busy ? "바꾸는 중…" : active ? "종영 처리" : "다시 상영 중으로"}
        </button>
      </header>

      {!active && (
        <p className="text-label text-text-2">
          종영한 영화입니다. 기록은 그대로 남아 있고, 영화 목록에서는 ‘종영’ 아래에 접혀 보입니다.
        </p>
      )}
      {error && (
        <p role="alert" className="text-label text-need-t">
          {error}
        </p>
      )}

      <p className="text-label text-text-3">
        오래된 날짜부터 보여 줍니다. 날짜를 누르면 그 날짜 일지로 갑니다. 여기서 고친 내용과 상태는 일지에도 그대로 반영됩니다.
      </p>

      {notice}

      <EntryList
        entries={entries}
        generation={generation}
        showDate
        currentMovieId={movie.id}
        today={today}
        emptyText="이 영화 태그가 달린 항목이 아직 없습니다. 일지에서 항목을 쓸 때 ‘영화 태그’를 달면 여기에 모입니다."
        {...handlers}
      />

      {dialogs}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { listEntriesByMovie } from "@/lib/db/entries";
import { movieStatus, updateMovie, type MovieInput } from "@/lib/db/movies";
import type { LogEntry, Movie } from "@/lib/db/types";
import { logEvent } from "@/lib/db/usage";
import { errorMessage } from "@/lib/errors";
import { EntryList } from "@/components/log/EntryList";
import { useEntryBoard } from "@/components/log/useEntryBoard";
import { KdmChip, MovieStatusChip } from "./MovieBadges";
import { MovieForm } from "./MovieForm";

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
 * 상태(차주개봉·상영중·차주종영·종영)·KDM 만료일·비고는 여기서도 고칠 수 있다(이름은 관리 화면에서만).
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

  const [info, setInfo] = useState(movie);
  const [editing, setEditing] = useState(false);
  const ended = movieStatus(info, today) === "ended";

  async function save(input: MovieInput) {
    // 이름은 여기서 고치지 않는다(폼에서도 숨김). 날짜·KDM·비고만 보낸다.
    const patch = {
      opens_on: input.opens_on,
      last_day: input.last_day,
      kdm_expires_on: input.kdm_expires_on,
      note: input.note,
    };
    try {
      const saved = await updateMovie(supabase, movie.id, patch, today);
      setInfo(saved);
      setEditing(false);
      logEvent(supabase, "movie_change", { action: "update", status: movieStatus(saved, today), count: 1 });
    } catch (e) {
      logEvent(supabase, "error", { where: "movie_update", message: errorMessage(e).slice(0, 200) });
      throw e;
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
        <h1 className="text-title font-bold">{info.name}</h1>
        <MovieStatusChip movie={info} today={today} />
        <KdmChip kdm={info.kdm_expires_on} today={today} quiet={ended} />
        {needCount > 0 && (
          <span className="rounded-pill border border-need-bd bg-need-bg px-2 py-0.5 text-label font-semibold text-need-t">
            미해결 <span className="num">{needCount}</span>
          </span>
        )}
        <span className="text-label text-text-3">
          기록 <span className="num">{entries.length}</span>건
        </span>

        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="ml-auto h-8 rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2"
          >
            상태·KDM 고치기
          </button>
        )}
      </header>

      {info.note && (
        <p className="text-label break-keep text-text-2">
          <span className="font-semibold text-text">비고</span> {info.note}
        </p>
      )}

      {editing && (
        <div className="rounded-md border border-border bg-surface p-3 shadow-sm">
          <MovieForm
            initial={info}
            today={today}
            withName={false}
            submitLabel="저장"
            onSubmit={save}
            onCancel={() => setEditing(false)}
          />
        </div>
      )}

      {ended && (
        <p className="text-label text-text-2">
          종영한 영화입니다. 기록은 그대로 남아 있고, 영화 목록에서는 ‘종영’ 아래에 접혀 보입니다.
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

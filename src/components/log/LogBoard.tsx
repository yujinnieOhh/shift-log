"use client";

import { useMemo, useSyncExternalStore } from "react";
import { createEntry, listEntriesByDate, listUpcoming } from "@/lib/db/entries";
import type { Category, LogEntry, Movie } from "@/lib/db/types";
import { Composer } from "./Composer";
import { EntryList } from "./EntryList";
import { useEntryBoard } from "./useEntryBoard";

type Props = {
  /** 이 화면이 보여주는 날짜 "YYYY-MM-DD" (KST). */
  date: string;
  /** 오늘 날짜 (KST). 서버가 정해서 내려 준다. */
  today: string;
  initialEntries: LogEntry[];
  /** 다가오는 일정(오늘보다 뒤 날짜의 항목). 오늘 일지를 볼 때만 내려온다. 그 외에는 null. */
  initialUpcoming: LogEntry[] | null;
  categories: Category[];
  /** 영화 목록(상영 중 + 종영). 영화 태그 선택에 쓴다. */
  initialMovies: Movie[];
};

const byCreated = (a: LogEntry, b: LogEntry) => a.created_at.localeCompare(b.created_at);
const byDateThenCreated = (a: LogEntry, b: LogEntry) =>
  a.entry_date.localeCompare(b.entry_date) || byCreated(a, b);

/** 주소 끝의 #e-<항목 id> 를 읽는다. 검색 결과에서 넘어왔을 때 어느 줄을 찾아왔는지 알기 위해서다. */
function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHashId = () => (window.location.hash.startsWith("#e-") ? window.location.hash.slice(3) : null);

/**
 * 일지 화면.
 *
 * 항목은 "이 날짜의 항목"과 "다가오는 일정"을 따로 두지 않고 한 목록(all)에 담는다.
 * 화면의 두 목록은 그 한 목록을 날짜 조건으로 걸러 보여 주는 것뿐이다.
 * → 같은 항목이 두 군데 복제되지 않으므로, 날짜를 옮기거나 내용을 고치면 양쪽이 저절로 맞는다.
 *
 * 수정·상태·삭제 같은 줄 단위 처리는 useEntryBoard(영화 화면과 공용)가 맡는다.
 */
export function LogBoard({ date, today, initialEntries, initialUpcoming, categories, initialMovies }: Props) {
  const showUpcoming = initialUpcoming !== null;
  const highlightId = useSyncExternalStore(subscribeHash, readHashId, () => null);

  const { supabase, all, setAll, generation, handlers, movieNames, requestMovie, dialogs } = useEntryBoard({
    initialEntries: [...initialEntries, ...(initialUpcoming ?? [])],
    initialMovies,
    reload: async (client) => {
      const [day, later] = await Promise.all([
        listEntriesByDate(client, date),
        showUpcoming ? listUpcoming(client, today) : Promise.resolve<LogEntry[]>([]),
      ]);
      return [...day, ...later];
    },
  });

  const dayEntries = useMemo(() => all.filter((e) => e.entry_date === date).sort(byCreated), [all, date]);
  const upcoming = useMemo(
    () => (showUpcoming ? all.filter((e) => e.entry_date > today).sort(byDateThenCreated) : []),
    [all, today, showUpcoming],
  );

  async function addEntry(input: {
    id: string;
    category: string;
    content: string;
    entryDate: string;
    movieId: string | null;
  }) {
    const saved = await createEntry(supabase, {
      id: input.id,
      category: input.category,
      content: input.content,
      entry_date: input.entryDate,
      movie_id: input.movieId,
    });
    // 재시도로 같은 id 가 두 번 돌아와도 목록에는 한 줄만 남긴다.
    setAll((prev) => [...prev.filter((e) => e.id !== saved.id), saved]);
  }

  return (
    <div className="flex flex-col gap-4">
      <Composer
        date={date}
        today={today}
        categories={categories}
        onSubmit={addEntry}
        movieNames={movieNames}
        onRequestMovie={requestMovie}
      />

      <EntryList entries={dayEntries} generation={generation} today={today} highlightId={highlightId} {...handlers} />

      {showUpcoming && (
        <section aria-labelledby="upcoming-title" className="mt-2 flex flex-col gap-2 border-l-4 border-plan-solid pl-3">
          <h2 id="upcoming-title" className="flex items-baseline gap-2 text-title font-bold">
            다가오는 일정
            <span className="num text-label font-semibold text-text-3">{upcoming.length}건</span>
          </h2>
          <EntryList
            entries={upcoming}
            generation={generation}
            showDate
            today={today}
            emptyText="예정된 일정이 없습니다. 위 작성 칸에서 날짜를 바꿔 등록하면, 그날이 될 때까지 여기에 계속 보입니다."
            {...handlers}
          />
        </section>
      )}

      {dialogs}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { createEntry, deleteEntry, listEntriesByDate, listUpcoming, updateEntry } from "@/lib/db/entries";
import { createMovie } from "@/lib/db/movies";
import type { Category, LogEntry, Movie, Status } from "@/lib/db/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MoviePicker } from "@/components/movie/MoviePicker";
import { Composer } from "./Composer";
import { EntryList } from "./EntryList";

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

/** 두 목록이 화면에 보이는 내용 기준으로 같은지 (순서 무관) */
function sameEntries(a: LogEntry[], b: LogEntry[]) {
  if (a.length !== b.length) return false;
  const byId = new Map(a.map((e) => [e.id, e]));
  return b.every((y) => {
    const x = byId.get(y.id);
    return (
      x !== undefined &&
      x.content === y.content &&
      x.status === y.status &&
      x.category === y.category &&
      x.entry_date === y.entry_date &&
      x.movie_id === y.movie_id
    );
  });
}

/** 주소 끝의 #e-<항목 id> 를 읽는다. 검색 결과에서 넘어왔을 때 어느 줄을 찾아왔는지 알기 위해서다. */
function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHashId = () => (window.location.hash.startsWith("#e-") ? window.location.hash.slice(3) : null);

/**
 * 일지 화면의 상태를 들고 있는 컴포넌트.
 *
 * 항목은 "이 날짜의 항목"과 "다가오는 일정"을 따로 두지 않고 한 목록(all)에 담는다.
 * 화면의 두 목록은 그 한 목록을 날짜 조건으로 걸러 보여 주는 것뿐이다.
 * → 같은 항목이 두 군데 복제되지 않으므로, 날짜를 옮기거나 내용을 고치면 양쪽이 저절로 맞는다.
 */
export function LogBoard({ date, today, initialEntries, initialUpcoming, categories, initialMovies }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const showUpcoming = initialUpcoming !== null;
  const highlightId = useSyncExternalStore(subscribeHash, readHashId, () => null);

  const [all, setAll] = useState<LogEntry[]>(() => [...initialEntries, ...(initialUpcoming ?? [])]);
  // 목록을 서버 값으로 통째로 갈아 끼울 때 올린다 → 각 줄을 새로 만들어 줄 안의 입력값도 새 값으로 맞춘다.
  const [generation, setGeneration] = useState(0);

  // 영화 목록과 "영화 선택 창" 상태. 창은 화면에 하나만 두고, 작성 칸과 각 줄이 같이 쓴다.
  const [movies, setMovies] = useState(initialMovies);
  const movieNames = useMemo(() => Object.fromEntries(movies.map((m) => [m.id, m.name])), [movies]);
  const [picker, setPicker] = useState<{ currentId: string | null; onPick: (movieId: string | null) => void } | null>(
    null,
  );

  const [deleting, setDeleting] = useState<LogEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const dayEntries = useMemo(() => all.filter((e) => e.entry_date === date).sort(byCreated), [all, date]);
  const upcoming = useMemo(
    () => (showUpcoming ? all.filter((e) => e.entry_date > today).sort(byDateThenCreated) : []),
    [all, today, showUpcoming],
  );

  // 지금 화면의 목록을 비동기 콜백에서도 읽을 수 있게 ref 에 맞춰 둔다.
  const shownRef = useRef<LogEntry[]>([]);
  useEffect(() => {
    shownRef.current = [...dayEntries, ...upcoming];
  }, [dayEntries, upcoming]);

  // 뒤로 가기·앞으로 가기로 돌아온 화면은 브라우저가 "예전에 받아 둔 목록"으로 그린다.
  // 그 사이에 쓴 항목이 빠져 보일 수 있어서, 화면이 뜰 때 최신 목록을 한 번 더 읽어 다르면 바꾼다.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listEntriesByDate(supabase, date),
      showUpcoming ? listUpcoming(supabase, today) : Promise.resolve<LogEntry[]>([]),
    ])
      .then(([day, later]) => {
        if (cancelled) return;
        const fresh = [...day, ...later];
        if (sameEntries(shownRef.current, fresh)) return;
        setAll(fresh);
        setGeneration((g) => g + 1);
      })
      .catch(() => {
        /* 실패하면 서버가 준 처음 목록을 그대로 쓴다 */
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, date, today, showUpcoming]);

  /** 한 항목의 일부 칸만 바꾼다. 응답에서 "내가 바꾼 칸"만 반영해, 여러 저장의 응답 순서가 뒤바뀌어도 서로를 되돌리지 않는다. */
  function patch(id: string, fields: Partial<LogEntry>) {
    setAll((prev) => prev.map((e) => (e.id === id ? { ...e, ...fields } : e)));
  }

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

  async function saveContent(id: string, content: string) {
    const saved = await updateEntry(supabase, id, { content });
    patch(id, { content: saved.content, updated_at: saved.updated_at });
  }

  async function saveStatus(id: string, status: Status | null) {
    // 상태 칸만 보낸다. 바뀐 시각(status_changed_at)은 DB 트리거가 찍어서 돌려준다.
    const saved = await updateEntry(supabase, id, { status });
    patch(id, { status: saved.status, status_changed_at: saved.status_changed_at, updated_at: saved.updated_at });
  }

  async function moveEntry(id: string, entryDate: string) {
    // 날짜 칸만 바꾼다. 항목을 복사하지 않으므로 옮긴 뒤에도 같은 한 줄이다.
    const saved = await updateEntry(supabase, id, { entry_date: entryDate });
    patch(id, { entry_date: saved.entry_date, updated_at: saved.updated_at });
  }

  async function saveMovie(id: string, movieId: string | null) {
    const saved = await updateEntry(supabase, id, { movie_id: movieId });
    patch(id, { movie_id: saved.movie_id, updated_at: saved.updated_at });
  }

  /** 새 영화를 추가하고 목록에 넣는다. 이미 있는 영화면 그 영화를 그대로 돌려받는다. */
  async function addMovie(name: string) {
    const movie = await createMovie(supabase, name);
    setMovies((prev) =>
      prev.some((m) => m.id === movie.id) ? prev : [...prev, movie].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    );
    return movie;
  }

  function requestMovie(currentId: string | null, onPick: (movieId: string | null) => void) {
    setPicker({ currentId, onPick });
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteEntry(supabase, deleting.id);
      setAll((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
    } catch {
      setDeleteError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const handlers = {
    onSaveContent: saveContent,
    onSaveStatus: saveStatus,
    onMove: moveEntry,
    onSaveMovie: saveMovie,
    onRequestMovie: requestMovie,
    movieNames,
    onRequestDelete: (entry: LogEntry) => {
      setDeleteError(null);
      setDeleting(entry);
    },
  };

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

      <MoviePicker
        open={picker !== null}
        movies={movies}
        currentId={picker?.currentId ?? null}
        onPick={(movieId) => {
          picker?.onPick(movieId);
          setPicker(null);
        }}
        onCreate={addMovie}
        onClose={() => setPicker(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="이 항목을 삭제할까요?"
        confirmLabel="삭제"
        busy={deleteBusy}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        {deleting && (
          <>
            <p className="rounded-sm border border-border bg-surface-2 px-2 py-1.5 text-text">
              <span className="mr-1.5 font-semibold">[{deleting.category}]</span>
              <span className="whitespace-pre-wrap">{deleting.content}</span>
            </p>
            <p className="mt-2">삭제하면 되돌릴 수 없습니다.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

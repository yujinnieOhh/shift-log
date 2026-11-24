"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { deleteEntry, updateEntry } from "@/lib/db/entries";
import { createMovie } from "@/lib/db/movies";
import type { LogEntry, Movie, Status } from "@/lib/db/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MoviePicker } from "@/components/movie/MoviePicker";
import type { EntryHandlers } from "./EntryList";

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

type Options = {
  initialEntries: LogEntry[];
  initialMovies: Movie[];
  /** 이 화면이 보여 주는 항목들을 서버에서 다시 읽는 방법 (화면마다 조건이 다르다: 날짜별 / 영화별) */
  reload: (supabase: SupabaseClient) => Promise<LogEntry[]>;
};

/**
 * 항목 목록을 다루는 화면들이 함께 쓰는 공통 처리.
 * 일지 화면과 영화 모아보기 화면이 같은 이 훅을 쓰기 때문에,
 * 내용 수정·상태 변경·날짜 옮기기·영화 태그·삭제가 어느 화면에서나 똑같이 동작하고 똑같이 저장된다.
 *
 * 돌려주는 것
 * - all / setAll: 화면이 들고 있는 항목 목록 (화면은 이걸 조건으로 걸러서 보여 준다)
 * - handlers: 각 줄(EntryRow)에 넘기는 저장 함수 묶음
 * - dialogs: 영화 선택 창 + 삭제 확인 창 (화면에 한 번 그려 넣는다)
 */
export function useEntryBoard({ initialEntries, initialMovies, reload }: Options) {
  const supabase = useMemo(() => createClient(), []);

  const [all, setAll] = useState<LogEntry[]>(initialEntries);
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

  // 비동기 콜백에서 최신 값을 읽기 위한 ref
  const allRef = useRef(all);
  const reloadRef = useRef(reload);
  useEffect(() => {
    allRef.current = all;
    reloadRef.current = reload;
  }, [all, reload]);

  // 뒤로 가기·앞으로 가기로 돌아온 화면은 브라우저가 "예전에 받아 둔 목록"으로 그린다.
  // 그 사이에 쓴 항목이 빠져 보일 수 있어서, 화면이 뜰 때 최신 목록을 한 번 더 읽어 다르면 바꾼다.
  useEffect(() => {
    let cancelled = false;
    reloadRef
      .current(supabase)
      .then((fresh) => {
        if (cancelled || sameEntries(allRef.current, fresh)) return;
        setAll(fresh);
        setGeneration((g) => g + 1);
      })
      .catch(() => {
        /* 실패하면 서버가 준 처음 목록을 그대로 쓴다 */
      });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  /** 한 항목의 일부 칸만 바꾼다. 응답에서 "내가 바꾼 칸"만 반영해, 여러 저장의 응답 순서가 뒤바뀌어도 서로를 되돌리지 않는다. */
  function patch(id: string, fields: Partial<LogEntry>) {
    setAll((prev) => prev.map((e) => (e.id === id ? { ...e, ...fields } : e)));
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

  const handlers: EntryHandlers = {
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

  const dialogs = (
    <>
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
    </>
  );

  return { supabase, all, setAll, generation, handlers, movieNames, requestMovie, dialogs };
}

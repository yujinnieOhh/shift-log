"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { createEntry, deleteEntry, updateEntry } from "@/lib/db/entries";
import { createMovie } from "@/lib/db/movies";
import { logEvent } from "@/lib/db/usage";
import { errorMessage } from "@/lib/errors";
import type { LogEntry, Movie, Status } from "@/lib/db/types";
import { addDays, diffDays, entryHref, formatShortDate } from "@/lib/date";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Modal";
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
      x.is_important === y.is_important &&
      x.important_until === y.important_until &&
      x.movie_ids.join(",") === y.movie_ids.join(",")
    );
  });
}

type Options = {
  initialEntries: LogEntry[];
  initialMovies: Movie[];
  /** 오늘 날짜 (KST). 중요 해제 날짜, 날짜 선택 기본값에 쓴다. */
  today: string;
  /** 이 화면이 보여 주는 항목들을 서버에서 다시 읽는 방법 (화면마다 조건이 다르다: 날짜별 / 영화별) */
  reload: (supabase: SupabaseClient) => Promise<LogEntry[]>;
  /** 카테고리 이름 목록(버튼 순서). 넘기면 줄의 더보기 메뉴에 "카테고리 변경"이 생긴다(지금은 일지 화면만). */
  categories?: string[];
};

/**
 * 항목 목록을 다루는 화면들이 함께 쓰는 공통 처리.
 * 일지 화면과 영화 모아보기 화면이 같은 이 훅을 쓰기 때문에,
 * 내용 수정·상태·중요·영화 태그·날짜 옮기기·다른 날짜에도 쓰기·삭제가 어느 화면에서나 똑같이 동작하고 똑같이 저장된다.
 *
 * 돌려주는 것
 * - all / setAll: 화면이 들고 있는 항목 목록 (화면은 이걸 조건으로 걸러서 보여 준다)
 * - handlers: 각 줄(EntryRow)에 넘기는 저장 함수 묶음
 * - dialogs: 영화 선택 창 · 날짜 선택 창 · 삭제 확인 창 (화면에 한 번 그려 넣는다)
 * - notice: "11/25 일지에도 썼습니다" 같은 안내 (화면에 한 번 그려 넣는다)
 */
export function useEntryBoard({ initialEntries, initialMovies, today, reload, categories }: Options) {
  const supabase = useMemo(() => createClient(), []);

  const [all, setAll] = useState<LogEntry[]>(initialEntries);
  // 목록을 서버 값으로 통째로 갈아 끼울 때 올린다 → 각 줄을 새로 만들어 줄 안의 입력값도 새 값으로 맞춘다.
  const [generation, setGeneration] = useState(0);

  // 영화 목록과 "영화 선택 창" 상태. 창은 화면에 하나만 두고, 작성 칸과 각 줄이 같이 쓴다.
  const [movies, setMovies] = useState(initialMovies);
  const movieNames = useMemo(() => Object.fromEntries(movies.map((m) => [m.id, m.name])), [movies]);
  const [picker, setPicker] = useState<{ currentIds: string[]; onPick: (movieIds: string[]) => void } | null>(null);

  const [deleting, setDeleting] = useState<LogEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 날짜 선택 창: 다른 날짜로 옮기기(move) / 다른 날짜에도 쓰기(copy)
  const [dating, setDating] = useState<{ entry: LogEntry; mode: "move" | "copy" } | null>(null);
  const [dateValue, setDateValue] = useState("");
  const [dateBusy, setDateBusy] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [copied, setCopied] = useState<LogEntry | null>(null);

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

  /**
   * 저장을 실행하고, 실패하면 사용 로그에 "어디서 어떤 오류가 났는지"를 남긴 뒤 그대로 다시 던진다.
   * (화면의 실패 표시·재시도는 원래대로 동작한다. 여기서는 기록만 덧붙인다.)
   */
  async function tracked<T>(where: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (e) {
      logEvent(supabase, "error", { where, message: errorMessage(e).slice(0, 200) });
      throw e;
    }
  }

  /** 한 항목의 일부 칸만 바꾼다. 응답에서 "내가 바꾼 칸"만 반영해, 여러 저장의 응답 순서가 뒤바뀌어도 서로를 되돌리지 않는다. */
  function patch(id: string, fields: Partial<LogEntry>) {
    setAll((prev) => prev.map((e) => (e.id === id ? { ...e, ...fields } : e)));
  }

  async function saveContent(id: string, content: string) {
    const saved = await tracked("entry_content", () => updateEntry(supabase, id, { content }));
    patch(id, { content: saved.content, updated_at: saved.updated_at });
  }

  async function saveStatus(id: string, status: Status | null) {
    // 상태 칸만 보낸다. 바뀐 시각(status_changed_at)은 DB 트리거가 찍어서 돌려준다.
    const saved = await tracked("entry_status", () => updateEntry(supabase, id, { status }));
    patch(id, { status: saved.status, status_changed_at: saved.status_changed_at, updated_at: saved.updated_at });
  }

  async function saveCategory(id: string, category: string) {
    const saved = await tracked("entry_category", () => updateEntry(supabase, id, { category }));
    // 일지 화면에서는 이 값이 바뀌는 순간 줄이 새 카테고리 묶음으로 옮겨 간다.
    patch(id, { category: saved.category, updated_at: saved.updated_at });
    logEvent(supabase, "category_change");
  }

  async function saveMovies(id: string, movieIds: string[]) {
    const saved = await tracked("entry_movies", () => updateEntry(supabase, id, { movie_ids: movieIds }));
    patch(id, { movie_ids: saved.movie_ids, updated_at: saved.updated_at });
    if (movieIds.length > 0) logEvent(supabase, "movie_tag", { count: movieIds.length, at: "edit" });
  }

  /**
   * 중요 켜기/끄기.
   * 켜면: 해제할 때까지 등록일 이후 모든 날짜 일지에 나온다.
   * 끄면: "어제까지 떠 있었다"고 적어 둔다(important_until). 지난 날짜 일지에는 남고, 오늘부터는 나오지 않는다.
   */
  async function saveImportant(id: string, important: boolean) {
    const saved = await tracked("entry_important", () =>
      updateEntry(
        supabase,
        id,
        important
          ? { is_important: true, important_until: null }
          : { is_important: false, important_until: addDays(today, -1) },
      ),
    );
    logEvent(supabase, important ? "important_on" : "important_off");
    patch(id, { is_important: saved.is_important, important_until: saved.important_until, updated_at: saved.updated_at });
  }

  /** 새 영화를 추가하고 목록에 넣는다. 이미 있는 영화면 그 영화를 그대로 돌려받는다. */
  async function addMovie(name: string) {
    const movie = await createMovie(supabase, name);
    setMovies((prev) =>
      prev.some((m) => m.id === movie.id) ? prev : [...prev, movie].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    );
    return movie;
  }

  function requestMovie(currentIds: string[], onPick: (movieIds: string[]) => void) {
    setPicker({ currentIds, onPick });
  }

  function requestDate(entry: LogEntry, mode: "move" | "copy") {
    setDating({ entry, mode });
    // 기본값은 그 항목 날짜의 다음 날 (가장 흔한 경우: "내일도")
    setDateValue(addDays(entry.entry_date, 1));
    setDateError(null);
  }

  async function confirmDate(e: React.FormEvent) {
    e.preventDefault();
    if (!dating || dateBusy) return;
    const { entry, mode } = dating;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      setDateError("날짜를 골라 주세요.");
      return;
    }
    if (dateValue === entry.entry_date) {
      setDateError("지금과 같은 날짜입니다. 다른 날짜를 골라 주세요.");
      return;
    }
    setDateBusy(true);
    setDateError(null);
    try {
      if (mode === "move") {
        // 날짜 칸만 바꾼다. 항목을 복사하지 않으므로 옮긴 뒤에도 같은 한 줄이다.
        const saved = await tracked("entry_move", () => updateEntry(supabase, entry.id, { entry_date: dateValue }));
        patch(entry.id, { entry_date: saved.entry_date, updated_at: saved.updated_at });
        setCopied(null);
        logEvent(supabase, "entry_move", { days: diffDays(entry.entry_date, dateValue) });
      } else {
        // 같은 내용의 새 항목을 그 날짜에 하나 더 만든다. 이후 두 항목은 서로 따로다.
        const saved = await tracked("entry_copy", () =>
          createEntry(supabase, {
            entry_date: dateValue,
            category: entry.category,
            content: entry.content,
            status: entry.status,
            movie_ids: entry.movie_ids,
          }),
        );
        setAll((prev) => [...prev, saved]);
        setCopied(saved);
        logEvent(supabase, "entry_copy", { days: diffDays(entry.entry_date, dateValue) });
      }
      setDating(null);
    } catch {
      setDateError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setDateBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await tracked("entry_delete", () => deleteEntry(supabase, deleting.id));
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
    ...(categories ? { onSaveCategory: saveCategory, categories } : {}),
    onSaveMovies: saveMovies,
    onSaveImportant: saveImportant,
    onRequestMovie: requestMovie,
    onRequestDate: requestDate,
    movieNames,
    onRequestDelete: (entry: LogEntry) => {
      setDeleteError(null);
      setDeleting(entry);
    },
  };

  const notice = copied && (
    <p role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-plan-bd bg-plan-bg px-3 py-2 text-label text-plan-t">
      {formatShortDate(copied.entry_date, today)} 일지에도 썼습니다.
      <Link href={entryHref(copied, today)} className="font-semibold underline">
        그 날짜 일지 열기
      </Link>
      <button type="button" onClick={() => setCopied(null)} className="ml-auto text-text-2 hover:text-text" aria-label="안내 닫기">
        ×
      </button>
    </p>
  );

  const dialogs = (
    <>
      <MoviePicker
        open={picker !== null}
        movies={movies}
        today={today}
        currentIds={picker?.currentIds ?? []}
        onPick={(movieIds) => {
          picker?.onPick(movieIds);
          setPicker(null);
        }}
        onCreate={addMovie}
        onClose={() => setPicker(null)}
      />

      <Modal
        open={dating !== null}
        onClose={() => !dateBusy && setDating(null)}
        labelledBy="date-action-title"
        className="w-[min(26rem,calc(100vw-2rem))]"
      >
        <form onSubmit={confirmDate} className="flex flex-col gap-3">
          <h2 id="date-action-title" className="text-title font-bold">
            {dating?.mode === "copy" ? "다른 날짜에도 쓰기" : "다른 날짜로 옮기기"}
          </h2>
          {dating && (
            <p className="rounded-sm border border-border bg-surface-2 px-2 py-1.5">
              <span className="mr-1.5 font-semibold">[{dating.entry.category}]</span>
              <span className="whitespace-pre-wrap">{dating.entry.content}</span>
            </p>
          )}
          <p className="text-label text-text-2">
            {dating?.mode === "copy"
              ? "고른 날짜 일지에 같은 내용의 항목을 하나 더 만듭니다. 지금 항목은 그대로 남고, 두 항목은 이후 따로 고칩니다."
              : "이 항목을 고른 날짜 일지로 보냅니다. 지금 날짜 일지에서는 사라집니다."}
          </p>
          <label className="flex items-center gap-2">
            <span className="text-label font-semibold text-text-2">날짜</span>
            <input
              type="date"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              autoFocus
              required
              className="num h-9 rounded-md border border-border-strong bg-surface px-2"
            />
            {dateValue && <span className="text-label text-text-3">{formatShortDate(dateValue, today)}</span>}
          </label>
          {dateError && (
            <p role="alert" className="text-label text-need-t">
              {dateError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDating(null)}
              disabled={dateBusy}
              className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2 disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={dateBusy}
              className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
            >
              {dateBusy ? "저장 중…" : dating?.mode === "copy" ? "이 날짜에도 쓰기" : "옮기기"}
            </button>
          </div>
        </form>
      </Modal>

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
            <p className="mt-2">
              삭제하면 되돌릴 수 없습니다.
              {deleting.is_important && " 중요 항목이라 이 항목이 떠 있던 모든 날짜 일지에서 사라집니다."}
            </p>
          </>
        )}
      </ConfirmDialog>
    </>
  );

  return { supabase, all, setAll, generation, handlers, movieNames, requestMovie, dialogs, notice, tracked };
}

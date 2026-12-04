"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  compareMovies,
  createMovie,
  datesForStatus,
  deleteMovie,
  MOVIE_STATUS_LABEL,
  MOVIE_STATUS_ORDER,
  movieStatus,
  setKdmForMovies,
  updateMovie,
  type MovieInput,
  type MovieStats,
  type MovieStatus,
} from "@/lib/db/movies";
import type { Movie } from "@/lib/db/types";
import { logEvent } from "@/lib/db/usage";
import { errorMessage } from "@/lib/errors";
import { useStoredOpen } from "@/lib/useStoredOpen";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { KdmChip, MovieStatusChip } from "@/components/movie/MovieBadges";
import { MovieForm } from "@/components/movie/MovieForm";

type Props = {
  initialMovies: Movie[];
  /** 영화별 일지 기록 수. 기록이 있는 영화는 지울 수 없다. */
  stats: Record<string, MovieStats>;
  today: string;
};

const smallButton = "h-7 shrink-0 rounded-md border border-border-strong px-2.5 text-label font-medium";

/**
 * 관리 화면의 영화 목록: 추가 · 수정 · 삭제, 여러 편을 골라 상태·KDM 한꺼번에 바꾸기.
 * 상태는 날짜로 정해진다(movieStatus). 여러 편을 한꺼번에 바꾸면 각 영화에 기본 날짜(다음 수요일 개봉 · 다가오는 화요일까지)가 들어간다.
 */
export function MovieManager({ initialMovies, stats, today }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [movies, setMovies] = useState(initialMovies);
  const [listOpen, setListOpen] = useStoredOpen("shiftlog:manage-movies-open");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bulkKdm, setBulkKdm] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  const [removing, setRemoving] = useState<Movie | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // 지우려는 순간 다른 사람이 태그를 달았으면(DB 가 거절) 그 영화는 "기록 있음"으로 다룬다
  const [taggedNow, setTaggedNow] = useState<Set<string>>(() => new Set());

  const sorted = useMemo(() => [...movies].sort(compareMovies(today)), [movies, today]);
  const current = sorted.filter((m) => movieStatus(m, today) !== "ended");
  const ended = sorted.filter((m) => movieStatus(m, today) === "ended");

  const recordCount = (m: Movie) => stats[m.id]?.total ?? 0;
  const hasRecords = (m: Movie) => recordCount(m) > 0 || taggedNow.has(m.id);
  const replace = (saved: Movie[]) => {
    const byId = new Map(saved.map((m) => [m.id, m]));
    setMovies((prev) => prev.map((m) => byId.get(m.id) ?? m));
  };

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setBulkMessage(null);
  }

  /** 목록(지금 상영·개봉 예정, 또는 종영) 전체를 고르거나 풀기 */
  function toggleAll(list: Movie[]) {
    const allOn = list.every((m) => selected.has(m.id));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const m of list) {
        if (allOn) next.delete(m.id);
        else next.add(m.id);
      }
      return next;
    });
    setBulkMessage(null);
  }

  async function add(input: MovieInput) {
    try {
      const saved = await createMovie(supabase, input.name, { ...input }, today);
      setMovies((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      logEvent(supabase, "movie_change", { action: "create", status: movieStatus(saved, today), count: 1 });
    } catch (e) {
      logEvent(supabase, "error", { where: "movie_create", message: errorMessage(e).slice(0, 200) });
      throw e;
    }
  }

  async function update(movie: Movie, input: MovieInput) {
    try {
      const saved = await updateMovie(supabase, movie.id, input, today);
      replace([saved]);
      setEditingId(null);
      logEvent(supabase, "movie_change", { action: "update", status: movieStatus(saved, today), count: 1 });
    } catch (e) {
      logEvent(supabase, "error", { where: "movie_update", message: errorMessage(e).slice(0, 200) });
      throw e;
    }
  }

  const selectedMovies = sorted.filter((m) => selected.has(m.id));

  async function bulkStatus(status: MovieStatus) {
    if (bulkBusy || selectedMovies.length === 0) return;
    setBulkBusy(true);
    setBulkMessage(null);
    // 영화마다 지금 날짜를 보고 기본 날짜를 채운다(이미 그 상태면 날짜를 그대로 둔다)
    const results = await Promise.allSettled(
      selectedMovies.map((m) => updateMovie(supabase, m.id, datesForStatus(m, status, today), today)),
    );
    const saved = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.length - saved.length;
    replace(saved);
    setBulkBusy(false);
    if (failed > 0) {
      setBulkMessage({ kind: "error", text: `${failed}편은 바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.` });
      logEvent(supabase, "error", { where: "movie_bulk_status", message: `${failed} failed` });
      return;
    }
    setSelected(new Set());
    setBulkMessage({
      kind: "info",
      text: `${saved.length}편을 ‘${MOVIE_STATUS_LABEL[status]}’으로 바꿨습니다.${
        status === "upcoming" || status === "ending" ? " 요일이 다른 영화가 있으면 ‘수정’에서 날짜를 고치세요." : ""
      }`,
    });
    logEvent(supabase, "movie_change", { action: "bulk_status", status, count: saved.length });
  }

  async function applyBulkKdm() {
    if (bulkBusy || selectedMovies.length === 0 || !bulkKdm) return;
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const saved = await setKdmForMovies(
        supabase,
        selectedMovies.map((m) => m.id),
        bulkKdm,
      );
      replace(saved);
      setSelected(new Set());
      setBulkKdm("");
      setBulkMessage({ kind: "info", text: `${saved.length}편의 KDM 만료일을 바꿨습니다.` });
      logEvent(supabase, "movie_change", { action: "bulk_kdm", count: saved.length });
    } catch (e) {
      setBulkMessage({ kind: "error", text: "바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요." });
      logEvent(supabase, "error", { where: "movie_bulk_kdm", message: errorMessage(e).slice(0, 200) });
    } finally {
      setBulkBusy(false);
    }
  }

  function openRemove(movie: Movie) {
    setRemoveError(null);
    setRemoving(movie);
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      const result = await deleteMovie(supabase, removing.id);
      if (result === "tagged") {
        // 그 사이 누군가 이 영화 태그를 달았다 → 지우지 않고 "기록 있음" 안내로 바꾼다
        setTaggedNow((prev) => new Set(prev).add(removing.id));
        return;
      }
      setMovies((prev) => prev.filter((m) => m.id !== removing.id));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(removing.id);
        return next;
      });
      if (editingId === removing.id) setEditingId(null);
      setRemoving(null);
      logEvent(supabase, "movie_change", { action: "delete", count: 1 });
    } catch (e) {
      setRemoveError("지우지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      logEvent(supabase, "error", { where: "movie_delete", message: errorMessage(e).slice(0, 200) });
    } finally {
      setRemoveBusy(false);
    }
  }

  /** 기록이 있어 못 지우는 영화를 종영으로 바꾸기 (삭제 창에서) */
  async function endInstead() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      const saved = await updateMovie(supabase, removing.id, datesForStatus(removing, "ended", today), today);
      replace([saved]);
      setRemoving(null);
      logEvent(supabase, "movie_change", { action: "update", status: "ended", count: 1 });
    } catch (e) {
      setRemoveError("바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      logEvent(supabase, "error", { where: "movie_end_instead", message: errorMessage(e).slice(0, 200) });
    } finally {
      setRemoveBusy(false);
    }
  }

  const row = (movie: Movie) => (
    <li key={movie.id} className="px-3 py-2">
      {editingId === movie.id ? (
        <MovieForm
          initial={movie}
          today={today}
          movies={movies}
          submitLabel="저장"
          onSubmit={(input) => update(movie, input)}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <input
            type="checkbox"
            checked={selected.has(movie.id)}
            onChange={() => toggle(movie.id)}
            aria-label={`${movie.name} 고르기`}
            className="h-4 w-4 shrink-0 accent-ink"
          />
          {/* 이름은 최소 10rem 을 지키고, 좁은 화면에서는 상태·KDM·버튼이 다음 줄로 내려간다 */}
          <div className="min-w-40 flex-1">
            <Link href={`/movies/${movie.id}`} className="font-semibold break-keep hover:underline">
              {movie.name}
            </Link>
            {movie.note && <p className="text-label break-keep text-text-2">{movie.note}</p>}
          </div>
          <MovieStatusChip movie={movie} today={today} />
          <span className="w-28 shrink-0 text-right">
            {movie.kdm_expires_on ? (
              <KdmChip kdm={movie.kdm_expires_on} today={today} quiet={movieStatus(movie, today) === "ended"} />
            ) : (
              <span className="text-label text-text-3">KDM 없음</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setEditingId(movie.id)}
            aria-label={`${movie.name} 수정`}
            className={`${smallButton} hover:bg-surface-2`}
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => openRemove(movie)}
            aria-label={`${movie.name} 삭제`}
            className={`${smallButton} text-need-t hover:border-need-bd hover:bg-need-bg`}
          >
            삭제
          </button>
        </div>
      )}
    </li>
  );

  const allLabel = (list: Movie[]) => (list.every((m) => selected.has(m.id)) ? "모두 풀기" : "모두 고르기");

  return (
    <div className="flex flex-col gap-3">
      {/* 영화 추가는 맨 위(목록을 접어 두어도 바로 쓸 수 있게) */}
      <div className="rounded-md border border-border bg-surface p-3 shadow-sm">
        <h3 className="mb-2 font-semibold">영화 추가</h3>
        <MovieForm today={today} movies={movies} submitLabel="추가" onSubmit={add} />
      </div>

      {/* 영화 목록은 카드 하나: 맨 위 줄 = 접기/펼치기 버튼(큰 꺾쇠 + "접기/펼치기" 글자),
          펼치면 같은 테두리 안에 한꺼번에 바꾸기 줄 → 영화 목록이 이어 붙는다. 접힌 상태는 이 컴퓨터에 기억. */}
      <div className="overflow-hidden rounded-md border border-border-strong bg-surface shadow-sm">
        <button
          type="button"
          aria-expanded={listOpen}
          aria-controls="manage-movie-list"
          onClick={() => setListOpen(!listOpen)}
          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-surface-2"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className={`shrink-0 text-text-2 transition-transform ${listOpen ? "rotate-90" : ""}`}
          >
            <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="shrink-0 font-semibold">영화 목록</span>
          <span className="min-w-0 flex-1 text-label text-text-3">
            상영중 · 차주개봉 <span className="num">{current.length}</span>편 · 종영 <span className="num">{ended.length}</span>편
            {selectedMovies.length > 0 && (
              <>
                {" "}
                · 고른 영화 <span className="num">{selectedMovies.length}</span>편
              </>
            )}
          </span>
          <span className="shrink-0 rounded-pill border border-border-strong bg-surface px-2.5 py-0.5 text-label font-medium text-text-2">
            {listOpen ? "접기" : "펼치기"}
          </span>
        </button>

        {listOpen && (
          <div id="manage-movie-list" className="border-t border-border">
            {/* 여러 편 한꺼번에 바꾸기 */}
            <div
              role="group"
              aria-label="고른 영화 한꺼번에 바꾸기"
              className="flex flex-col gap-2 border-b border-border bg-surface-2 px-3 py-2.5"
            >
              <p className="text-label font-semibold">
                {selectedMovies.length === 0 ? (
                  <span className="font-normal text-text-3">영화를 체크하면 상태·KDM 만료일을 한꺼번에 바꿀 수 있습니다.</span>
                ) : (
                  <>
                    고른 영화 <span className="num">{selectedMovies.length}</span>편
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      className="ml-2 text-label font-normal text-text-2 underline hover:text-text"
                    >
                      고르기 풀기
                    </button>
                  </>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 text-label text-text-2">상태</span>
                  {MOVIE_STATUS_ORDER.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void bulkStatus(s)}
                      disabled={bulkBusy || selectedMovies.length === 0}
                      className={`${smallButton} bg-surface hover:bg-surface-2 disabled:opacity-40`}
                    >
                      {MOVIE_STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <label htmlFor="bulk-kdm" className="mr-1 text-label text-text-2">
                    KDM 만료일
                  </label>
                  <input
                    id="bulk-kdm"
                    type="date"
                    value={bulkKdm}
                    onChange={(e) => setBulkKdm(e.target.value)}
                    disabled={bulkBusy || selectedMovies.length === 0}
                    className="num h-7 rounded-md border border-border-strong bg-surface px-2 text-label disabled:opacity-40"
                  />
                  <button
                    type="button"
                    onClick={() => void applyBulkKdm()}
                    disabled={bulkBusy || selectedMovies.length === 0 || !bulkKdm}
                    className={`${smallButton} bg-surface hover:bg-surface-2 disabled:opacity-40`}
                  >
                    적용
                  </button>
                </div>
              </div>
              {bulkMessage && (
                <p
                  role={bulkMessage.kind === "error" ? "alert" : "status"}
                  className={`text-label ${bulkMessage.kind === "error" ? "text-need-t" : "text-text-2"}`}
                >
                  {bulkMessage.text}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 p-3">
              {current.length === 0 ? (
                <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
                  상영중이거나 개봉 예정인 영화가 없습니다. 위에서 추가하세요.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-2 px-1">
                    <h3 className="font-semibold">
                      상영중 · 차주개봉 <span className="num text-label text-text-3">{current.length}편</span>
                    </h3>
                    <button type="button" onClick={() => toggleAll(current)} className="text-label text-text-2 underline hover:text-text">
                      {allLabel(current)}
                    </button>
                  </div>
                  <ul className="divide-y divide-border rounded-sm border border-border bg-surface">{current.map(row)}</ul>
                </div>
              )}

              {ended.length > 0 && (
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-baseline gap-2 rounded-md px-1 py-1 font-semibold hover:bg-surface-2">
                    <span aria-hidden="true" className="text-text-3 group-open:rotate-90">
                      ▸
                    </span>
                    종영 <span className="num text-label text-text-3">{ended.length}편</span>
                  </summary>
                  <div className="mt-1 flex flex-col gap-1">
                    <div className="px-1">
                      <button type="button" onClick={() => toggleAll(ended)} className="text-label text-text-2 underline hover:text-text">
                        {allLabel(ended)}
                      </button>
                    </div>
                    <ul className="divide-y divide-border rounded-sm border border-border bg-surface">{ended.map(row)}</ul>
                  </div>
                </details>
              )}
            </div>
          </div>
        )}
      </div>

      {removing && hasRecords(removing) ? (
        <ConfirmDialog
          open
          title="지울 수 없는 영화"
          confirmLabel="종영으로 바꾸기"
          confirmTone="ink"
          busyLabel="바꾸는 중…"
          cancelLabel="닫기"
          busy={removeBusy}
          error={removeError}
          onConfirm={movieStatus(removing, today) === "ended" ? undefined : () => void endInstead()}
          onCancel={() => setRemoving(null)}
        >
          <p>
            <strong className="font-semibold text-text">{removing.name}</strong> 태그가 달린 일지 기록이
            {recordCount(removing) > 0 ? (
              <>
                {" "}
                <span className="num">{recordCount(removing)}</span>건
              </>
            ) : null}{" "}
            있어서 지울 수 없습니다. 지우면 그 기록들과 영화의 연결이 끊기기 때문입니다.
          </p>
          <p className="mt-1">
            {movieStatus(removing, today) === "ended"
              ? "이미 종영으로 접혀 있으니 그대로 두면 됩니다."
              : "상영이 끝났다면 종영으로 바꾸세요. 기록은 그대로 남고 목록에서는 종영 아래로 접힙니다."}
          </p>
        </ConfirmDialog>
      ) : (
        <ConfirmDialog
          open={removing !== null}
          title="영화 삭제"
          confirmLabel="삭제"
          busy={removeBusy}
          error={removeError}
          onConfirm={() => void confirmRemove()}
          onCancel={() => setRemoving(null)}
        >
          {removing && (
            <>
              <p>
                <strong className="font-semibold text-text">{removing.name}</strong>을(를) 목록에서 지웁니다. 되돌릴 수 없습니다.
              </p>
              <p className="mt-1">이 영화 태그가 달린 일지 기록이 없어서 지울 수 있습니다.</p>
            </>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

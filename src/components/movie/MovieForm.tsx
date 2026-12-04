"use client";

import { useId, useState } from "react";
import { addDays, formatShortDate, weekdayOf } from "@/lib/date";
import {
  checkDates,
  cleanMovieName,
  datesForStatus,
  MOVIE_STATUS_LABEL,
  MOVIE_STATUS_ORDER,
  movieKey,
  movieStatus,
  type MovieDates,
  type MovieInput,
  type MovieStatus,
} from "@/lib/db/movies";
import type { Movie } from "@/lib/db/types";

type Props = {
  /** 고칠 때는 그 영화, 새로 만들 때는 비워 둔다 */
  initial?: Movie;
  today: string;
  /** 이름 칸을 보일지(관리 화면 = 보임, 영화 상세 = 숨김: 이름은 관리 화면에서만 고친다) */
  withName?: boolean;
  /** 이름이 겹치는지 검사할 영화 목록 (withName 일 때) */
  movies?: Movie[];
  submitLabel: string;
  /** 저장. 실패하면 throw 하면 된다(입력한 내용은 그대로 남고 안내가 뜬다). */
  onSubmit: (input: MovieInput) => Promise<void>;
  onCancel?: () => void;
};

const toggleBase = "h-8 rounded-pill border px-3 text-label font-semibold transition-colors";
const toggleOn = "border-ink bg-ink text-on-ink";
const toggleOff = "border-border-strong bg-surface text-text-2 hover:bg-surface-2 hover:text-text";
const dateInput = "num h-9 rounded-md border border-border-strong bg-surface px-2";

/** 이 상태일 때 고칠 날짜 칸: 차주개봉 = 개봉일, 차주종영·종영 = 마지막 상영일, 상영중 = 없음 */
const DATE_FIELD: Record<MovieStatus, keyof MovieDates | null> = {
  upcoming: "opens_on",
  showing: null,
  ending: "last_day",
  ended: "last_day",
};

/** 저장하면 어떻게 되는지 한 문장으로 */
function describeSchedule(status: MovieStatus, dates: MovieDates, today: string): string {
  const d = (s: string) => formatShortDate(s, today);
  switch (status) {
    case "upcoming":
      return dates.opens_on ? `${d(dates.opens_on)}에 개봉하고, 그날부터 저절로 ‘상영중’이 됩니다.` : "";
    case "ending":
      return dates.last_day
        ? `${d(dates.last_day)}까지 상영하고, ${d(addDays(dates.last_day, 1))}부터 저절로 ‘종영’이 됩니다.`
        : "";
    case "ended":
      return dates.last_day ? `${d(dates.last_day)}까지 상영한 영화로 남습니다.` : "";
    case "showing":
      return "끝나는 날이 정해지면 ‘차주종영’으로 바꾸세요.";
  }
}

/**
 * 영화 추가·수정 칸. 상태를 고르면 날짜가 기본값(차주개봉 = 다음 수요일, 차주종영 = 다가오는 화요일)으로 채워지고,
 * 요일이 다른 드문 경우에는 날짜만 고치면 된다. 아래에 "12/8 (화)까지 상영하고 12/9 (수)부터 종영" 처럼 결과 문장을 보여 준다.
 */
export function MovieForm({ initial, today, withName = true, movies = [], submitLabel, onSubmit, onCancel }: Props) {
  const id = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [status, setStatus] = useState<MovieStatus>(initial ? movieStatus(initial, today) : "upcoming");
  const [dates, setDates] = useState<MovieDates>(() =>
    initial ? { opens_on: initial.opens_on, last_day: initial.last_day } : datesForStatus({ opens_on: null, last_day: null }, "upcoming", today),
  );
  const [kdm, setKdm] = useState(initial?.kdm_expires_on ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleaned = cleanMovieName(name);
  const same = withName ? movies.find((m) => m.id !== initial?.id && movieKey(m.name) === movieKey(cleaned)) : undefined;
  const missing = withName && !cleaned ? "영화 이름을 적어 주세요." : same ? `이미 있는 영화입니다: ${same.name}` : checkDates(status, dates, today);

  const field = DATE_FIELD[status];
  const fieldValue = field ? dates[field] : null;
  // 보통은 수요일 개봉 · 화요일 마지막 상영. 다른 요일이면 한 번 더 확인하라고 알려 준다.
  const usualDay = field === "opens_on" ? 3 : 2;
  const unusual = status !== "ended" && fieldValue !== null && weekdayOf(fieldValue) !== usualDay;

  function pick(next: MovieStatus) {
    setStatus(next);
    setDates((prev) => datesForStatus(prev, next, today));
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (missing) {
      setError(missing);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: cleaned, ...dates, kdm_expires_on: kdm || null, note: note.trim() });
      if (!initial) {
        // 새로 추가했으면 다음 영화를 바로 적을 수 있게 이름·KDM·비고를 비운다(상태·날짜는 이어서 쓰기 쉽게 그대로)
        setName("");
        setKdm("");
        setNote("");
      }
    } catch {
      setError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      {withName && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-name`} className="text-label font-semibold text-text-2">
            영화 이름
          </label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="예: 주토피아 2"
            autoComplete="off"
            maxLength={60}
            className="h-9 rounded-md border border-border-strong bg-surface px-3 placeholder:text-text-3"
          />
        </div>
      )}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-label font-semibold text-text-2">상태</legend>
        <div className="flex flex-wrap gap-1">
          {MOVIE_STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => pick(s)}
              className={`${toggleBase} ${status === s ? toggleOn : toggleOff}`}
            >
              {MOVIE_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {field && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-date`} className="text-label font-semibold text-text-2">
              {field === "opens_on" ? "개봉일" : "마지막 상영일"}
            </label>
            <input
              id={`${id}-date`}
              type="date"
              value={fieldValue ?? ""}
              min={status === "upcoming" ? addDays(today, 1) : status === "ending" ? today : undefined}
              max={status === "ended" ? addDays(today, -1) : undefined}
              onChange={(e) => {
                setDates((prev) => ({ ...prev, [field]: e.target.value || null }));
                setError(null);
              }}
              className={dateInput}
            />
            {fieldValue && <span className="num text-label font-semibold">{formatShortDate(fieldValue, today)}</span>}
            <span className={`text-label ${unusual ? "font-semibold text-warn-t" : "text-text-3"}`}>
              {status === "ended"
                ? ""
                : unusual
                  ? `보통은 ${field === "opens_on" ? "수요일 개봉" : "화요일까지 상영"}입니다. 날짜가 맞는지 확인하세요.`
                  : `보통 ${field === "opens_on" ? "수요일 개봉" : "화요일까지 상영"}. 다르면 날짜를 고치세요.`}
            </span>
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-kdm`} className="text-label font-semibold text-text-2">
          KDM 만료일
        </label>
        <input
          id={`${id}-kdm`}
          type="date"
          value={kdm}
          onChange={(e) => {
            setKdm(e.target.value);
            setError(null);
          }}
          className={dateInput}
        />
        {kdm && (
          <>
            <span className="num text-label font-semibold">{formatShortDate(kdm, today)}</span>
            <button
              type="button"
              onClick={() => setKdm("")}
              className="h-7 rounded-md border border-border-strong px-2 text-label font-medium hover:bg-surface-2"
            >
              비우기
            </button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="text-label font-semibold text-text-2">
          비고
        </label>
        <input
          id={`${id}-note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="예: 쿠키 있음"
          autoComplete="off"
          maxLength={200}
          className="h-9 rounded-md border border-border-strong bg-surface px-3 placeholder:text-text-3"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <p aria-live="polite" className="min-w-0 flex-1 text-label text-text-2 break-keep">
          <strong className="font-semibold text-text">{MOVIE_STATUS_LABEL[status]}</strong> {describeSchedule(status, dates, today)}
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2 disabled:opacity-50"
          >
            취소
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
        >
          {busy ? "저장 중…" : submitLabel}
        </button>
      </div>
      {error && (
        <p role="alert" className="-mt-1 text-label text-need-t">
          {error}
        </p>
      )}
    </form>
  );
}

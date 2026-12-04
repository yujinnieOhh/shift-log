import { formatShortDate } from "@/lib/date";
import { kdmLeft, KDM_ALERT_DAYS, MOVIE_STATUS_LABEL, movieStatus, type MovieStatus } from "@/lib/db/movies";
import type { Movie } from "@/lib/db/types";

const chip = "inline-flex shrink-0 items-center gap-1 rounded-pill border px-2 py-0.5 text-label font-semibold whitespace-nowrap";

/** 상태별 색: 차주개봉 초록 · 상영중 검정 · 차주종영 주황(곧 끝남) · 종영 회색 */
const STATUS_STYLE: Record<MovieStatus, string> = {
  upcoming: "border-plan-bd bg-plan-bg text-plan-t",
  showing: "border-ink bg-ink text-on-ink",
  ending: "border-warn-bd bg-warn-bg text-warn-t",
  ended: "border-border-strong bg-surface text-text-2",
};

/** 상태에 딸린 날짜 문구: "12/9 (수) 개봉", "12/8 (화)까지"(마지막 상영일), "오늘까지" */
export function statusDateText(movie: Movie, today: string): string | null {
  switch (movieStatus(movie, today)) {
    case "upcoming":
      return `${formatShortDate(movie.opens_on!, today)} 개봉`;
    case "ending":
      return movie.last_day === today ? "오늘까지" : `${formatShortDate(movie.last_day!, today)}까지`;
    case "ended":
      return movie.last_day ? `${formatShortDate(movie.last_day, today)}까지` : null;
    case "showing":
      return null;
  }
}

/** 상태 칩: "차주종영 · 12/8 (화)까지". hideLabel 이면 날짜만(목록이 이미 상태별로 나뉜 곳). */
export function MovieStatusChip({ movie, today, hideLabel = false }: { movie: Movie; today: string; hideLabel?: boolean }) {
  const status = movieStatus(movie, today);
  const date = statusDateText(movie, today);
  if (hideLabel && !date) return null;
  return (
    <span className={`${chip} ${STATUS_STYLE[status]}`}>
      {!hideLabel && MOVIE_STATUS_LABEL[status]}
      {!hideLabel && date && <span aria-hidden="true">·</span>}
      {date && <span className="num font-medium">{date}</span>}
    </span>
  );
}

/**
 * KDM 칩. 만료 7일 전부터 빨강으로 "KDM D-3", 당일·지난 뒤에는 진한 빨강 "KDM 오늘 만료" / "KDM 만료됨".
 * alertOnly 면 챙길 때(7일 이하)만 그린다(목록). 아니면 날짜가 있을 때 늘 그린다(상세·관리).
 * quiet(종영한 영화)면 챙길 필요가 없으므로 빨강 없이 날짜만 회색으로(alertOnly 와 같이 쓰면 안 그린다).
 */
export function KdmChip({
  kdm,
  today,
  alertOnly = false,
  quiet = false,
}: {
  kdm: string | null;
  today: string;
  alertOnly?: boolean;
  quiet?: boolean;
}) {
  const left = kdmLeft(kdm, today);
  if (!left) return null;
  const alert = !quiet && left.days <= KDM_ALERT_DAYS;
  if (alertOnly && !alert) return null;
  const style =
    alert && left.days <= 0
      ? "border-need-solid bg-need-solid text-white"
      : alert
        ? "border-need-bd bg-need-bg text-need-t"
        : "border-border-strong bg-surface text-text-2";
  return (
    <span className={`${chip} ${style}`} title={`KDM 만료일 ${formatShortDate(kdm!, today)}`}>
      KDM
      <span className="num">{alert ? left.text : formatShortDate(kdm!, today)}</span>
    </span>
  );
}

/** 메모장 아이콘 */
export function NoteIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 1.75h6.25l2.75 2.75v9.75h-9z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M9.5 1.75v3h3M5.5 7.5h5M5.5 10h5M5.5 12.25h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 비고가 있을 때만 보이는 메모장 아이콘. 마우스를 올리면(또는 그 줄에 키보드로 가면) 비고 내용이 말풍선으로 뜬다.
 * 줄 링크에 group/row 를 달아 두면 키보드 포커스에도 반응한다. 화면 낭독기는 숨은 글자로 비고를 읽는다.
 */
export function MovieNoteHint({ note }: { note: string }) {
  if (!note) return null;
  return (
    <span className="group/note relative inline-flex shrink-0 text-text-2">
      <NoteIcon />
      <span className="sr-only">비고: {note}</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-full left-0 z-20 mt-1.5 hidden w-max max-w-72 rounded-md bg-ink px-2 py-1 text-label font-normal break-keep whitespace-normal text-on-ink shadow-md group-hover/note:block group-focus-visible/row:block"
      >
        <span className="font-semibold">비고</span> {note}
      </span>
    </span>
  );
}

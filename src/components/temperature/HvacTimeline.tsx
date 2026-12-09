"use client";

import { HOURS, unitLabel } from "@/lib/db/temperature";
import { formatMinutes, type Interval } from "@/lib/hvac";
import { DAY_START_HOUR, toTimeString } from "@/lib/date";

export type ScreenTimeline = {
  screen: number;
  intervals: Interval[];
  /** 이 날짜의 가동 합계 (밀리초) */
  totalMs: number;
  /** 지금(지난 날짜면 그 날 끝) 켜져 있는지 */
  on: boolean;
  /** 마지막으로 켜거나 끈 시각 (밀리초). 기록이 하나도 없으면 null */
  lastAtMs: number | null;
};

type Props = {
  rows: ScreenTimeline[];
  /** 그 영업일의 시작 = 그날 03시 (밀리초) */
  dayStartMs: number;
  /** 오늘이면 지금 시각(그 뒤는 "아직"으로 비워 둔다), 지난 날짜면 null */
  nowMs: number | null;
  /** 구간 이름 "09:10–11:40", "13:05–가동 중" */
  intervalLabel: (iv: Interval) => string;
  onEdit: (screen: number, iv: Interval) => void;
};

const HOUR_MS = 3_600_000;
const FIRST_HOUR = HOURS[0];
const LAST_HOUR = HOURS[HOURS.length - 1];

type Piece = { on: boolean; fromMs: number; toMs: number; interval?: Interval };

/** 보이는 범위 안을 가동(빨강) · 꺼짐(파랑) 조각으로 나눈다. knownToMs 뒤는 "아직"이라 조각을 만들지 않는다. */
function toPieces(intervals: Interval[], fromMs: number, knownToMs: number): Piece[] {
  const pieces: Piece[] = [];
  let cursor = fromMs;
  for (const iv of [...intervals].sort((a, b) => a.fromMs - b.fromMs)) {
    const from = Math.max(iv.fromMs, fromMs);
    const to = Math.min(iv.toMs, knownToMs);
    if (to <= from) continue;
    if (from > cursor) pieces.push({ on: false, fromMs: cursor, toMs: from });
    pieces.push({ on: true, fromMs: from, toMs: to, interval: iv });
    cursor = Math.max(cursor, to);
  }
  if (knownToMs > cursor) pieces.push({ on: false, fromMs: cursor, toMs: knownToMs });
  return pieces;
}

/** 지금 상태가 이어진 시간: "방금", "32분", "1시간 12분", "2일 3시간" (내림) */
function formatSince(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분째`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours}시간째` : `${hours}시간 ${minutes % 60}분째`;
  const days = Math.floor(hours / 24);
  return hours % 24 === 0 ? `${days}일째` : `${days}일 ${hours % 24}시간째`;
}

const clock = (ms: number) => toTimeString(new Date(ms).toISOString());

/**
 * 관별 가동 기록을 막대로 보여 준다. 관마다 한 줄, 가로축은 07~23시.
 * - 빨강 = 가동(ON), 파랑 = 꺼짐(OFF), 회색 = 아직 오지 않은 시간(오늘의 지금 이후). 1시간마다 흰 눈금.
 * - 막대에 마우스를 올리면 그 구간의 시각과 길이가 말풍선으로 뜬다. 빨간 구간을 누르면 시각을 고치거나 지운다.
 * - 오른쪽 글자: 지금 상태가 얼마나 이어졌는지("32분째 ON", 오늘만) · 그 날 가동 합계.
 * - 07시 전이나 23시 뒤에 켜고 끈 기록이 있으면 그 날만 범위를 넓혀 그 시간까지 보여 준다(기록이 막대 밖으로 숨지 않게).
 *   영업일은 03시 ~ 다음 날 03시라, 자정 뒤 기록은 24·01·02시 눈금으로 이어진다.
 */
export function HvacTimeline({ rows, dayStartMs, nowMs, intervalLabel, onEdit }: Props) {
  // 시(hour)는 그 날짜 0시부터 센다(03시 = 3, 다음 날 01시 = 25). 영업일 범위는 3 ~ 27.
  const midnightMs = dayStartMs - DAY_START_HOUR * HOUR_MS;
  // 보여 줄 범위(시). 전날부터 이어진 구간(시작 시각에 걸친 것)·다음 날로 이어진 구간(끝 시각에 걸친 것)은 범위를 넓히지 않는다.
  let startHour = FIRST_HOUR;
  let endHour = LAST_HOUR;
  for (const { intervals } of rows) {
    for (const iv of intervals) {
      if (iv.start) startHour = Math.min(startHour, Math.floor((iv.fromMs - midnightMs) / HOUR_MS));
      if (iv.end || nowMs !== null) endHour = Math.max(endHour, Math.ceil((iv.toMs - midnightMs) / HOUR_MS));
    }
  }
  startHour = Math.max(DAY_START_HOUR, startHour);
  endHour = Math.min(24 + DAY_START_HOUR, endHour);

  const rangeFrom = midnightMs + startHour * HOUR_MS;
  const rangeTo = midnightMs + endHour * HOUR_MS;
  const knownTo = nowMs === null ? rangeTo : Math.min(Math.max(nowMs, rangeFrom), rangeTo);
  const span = rangeTo - rangeFrom;
  // 소수 셋째 자리까지만(서버와 브라우저가 그린 값이 글자 하나까지 같아야 한다)
  const pct = (ms: number) => Math.round(((ms - rangeFrom) / span) * 100_000) / 1000;
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);

  // 축 줄과 막대 줄이 같은 칸 구성을 써야 눈금이 맞는다
  const grid = "grid grid-cols-[2.5rem_minmax(0,1fr)_8.5rem_7.5rem] items-center gap-x-3";

  return (
    <div className="rounded-md border border-border bg-surface px-3 pt-1.5 pb-1">
      {/* 시간 눈금 숫자 (좁은 화면에서는 두 시간마다) */}
      <div aria-hidden="true" className={grid}>
        <span />
        <div className="relative h-5">
          {hours.map((h, i) => (
            <span
              key={h}
              style={{ left: `${Math.round((i / (hours.length - 1)) * 100_000) / 1000}%` }}
              className={`num absolute top-1 -translate-x-1/2 text-meta text-text-3 ${
                (h - startHour) % 2 === 1 ? "hidden sm:block" : ""
              }`}
            >
              {String(h % 24).padStart(2, "0")}
            </span>
          ))}
        </div>
        <span />
        <span />
      </div>

      <ul>
        {rows.map(({ screen, intervals, totalMs, on, lastAtMs }) => {
          const pieces = toPieces(intervals, rangeFrom, knownTo);
          return (
            <li key={screen} className={`${grid} border-t border-border py-1.5 first:border-t-0`}>
              <span className="font-bold whitespace-nowrap">{unitLabel(screen)}</span>

              <div className="relative h-5 bg-border">
                {pieces.map((p) => {
                  const style = { left: `${pct(p.fromMs)}%`, width: `${pct(p.toMs) - pct(p.fromMs)}%` };
                  const tip = p.interval
                    ? `${intervalLabel(p.interval)} · ${formatMinutes(p.interval.toMs - p.interval.fromMs)} 가동`
                    : `${clock(p.fromMs)}–${clock(p.toMs)} · ${formatMinutes(p.toMs - p.fromMs)} 꺼짐`;
                  // 말풍선이 아래 줄 막대에 가리지 않도록, 마우스를 올린 조각은 z-30 으로 위로 올린다
                  const tooltip = (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute top-full left-1/2 z-20 mt-1.5 hidden w-max -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-left text-label font-normal whitespace-nowrap text-on-ink shadow-md group-hover:block group-focus-visible:block"
                    >
                      <span className="num font-semibold">{tip}</span>
                      {p.interval && <span className="block opacity-80">누르면 시각을 고치거나 지웁니다</span>}
                    </span>
                  );
                  return p.interval ? (
                    <button
                      key={`on-${p.fromMs}`}
                      type="button"
                      onClick={() => onEdit(screen, p.interval!)}
                      aria-label={`${unitLabel(screen)} ${tip}, 누르면 고치기`}
                      style={style}
                      className="group absolute inset-y-0 min-w-[3px] bg-hvac-on hover:z-30 hover:brightness-110 focus-visible:z-30"
                    >
                      {tooltip}
                    </button>
                  ) : (
                    <span key={`off-${p.fromMs}`} style={style} className="group absolute inset-y-0 bg-hvac-off hover:z-30">
                      {tooltip}
                    </span>
                  );
                })}
                {/* 1시간마다 흰 눈금. 마우스는 아래 막대로 통과시킨다 */}
                {hours.slice(1, -1).map((h, i) => (
                  <span
                    key={h}
                    aria-hidden="true"
                    style={{ left: `${Math.round(((i + 1) / (hours.length - 1)) * 100_000) / 1000}%` }}
                    className="pointer-events-none absolute inset-y-0 w-px bg-surface"
                  />
                ))}
              </div>

              <span className={`num text-right font-semibold whitespace-nowrap ${on ? "text-hvac-on" : "text-hvac-off"}`}>
                {nowMs === null ? "" : lastAtMs === null ? "OFF" : `${formatSince(nowMs - lastAtMs)} ${on ? "ON" : "OFF"}`}
              </span>
              <span className="num text-right whitespace-nowrap text-text-2">합계 {formatMinutes(totalMs)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

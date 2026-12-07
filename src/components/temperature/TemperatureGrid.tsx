"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  HOURS,
  SCREENS,
  clearTemperature,
  fromTenths,
  saveTemperature,
  saveTemperatures,
  setHourSkipped,
  toTenths,
  type LatestTemp,
  type TemperatureRecord,
} from "@/lib/db/temperature";
import { DAY_START_HOUR, nowHour, toTimeString } from "@/lib/date";
import { logEvent } from "@/lib/db/usage";
import type { SaveState } from "@/lib/useAutosave";
import { TempCell } from "./TempCell";

type Props = {
  /** 기록 날짜 "YYYY-MM-DD" (KST) */
  date: string;
  /** 오늘 일지인지 (지금 시간대 줄을 강조할지) */
  isToday: boolean;
  initialRecords: TemperatureRecord[];
  /** 이 날짜보다 앞선 기록의 관별 마지막 값. 하루의 첫 줄을 채울 때 쓴다. */
  baseline: Record<number, LatestTemp>;
  /** 관별 "가장 마지막 온도 기록"이 바뀔 때마다 알려 준다 (냉난방 현황에서 현재 온도로 보여 준다). */
  onLatestChange?: (latest: Record<number, LatestTemp>) => void;
  /** 이 날짜에 "기록 안 함"으로 표시한 시간대. null 이면 그 기능을 쓸 수 없는 상태(테이블 없음)라 버튼을 숨긴다. */
  initialSkipped: number[] | null;
};

type Cell = { tenths: number; created_at: string; updated_at: string };
const cellKey = (hour: number, screen: number) => `${hour}-${screen}`;

/** 지금 몇 시인지(KST)를 20초마다 확인한다. 시간이 바뀌면 강조 줄과 보이는 구간이 따라 옮겨 간다. */
function subscribeMinute(onChange: () => void) {
  const timer = setInterval(onChange, 20_000);
  return () => clearInterval(timer);
}

/** 한 번에 보여 주는 줄 수 (지금 시간대와 그 위아래 두 줄씩) */
const VISIBLE_ROWS = 5;
/** 다른 시간대를 보고 있다가 이만큼 손을 대지 않으면 지금 시간대로 돌아간다 */
const RETURN_AFTER_MS = 60_000;

/**
 * 온도 기록 표. 행 = 시간대(07~23시), 열 = 1~7관. 한 번에 다섯 줄만 보이고 나머지는 표 안에서 스크롤한다.
 * 화면의 표 모양이 곧 데이터 모양이다: (날짜 · 시각 · 관) 한 칸이 DB 의 한 행.
 */
export function TemperatureGrid({ date, isToday, initialRecords, baseline, initialSkipped, onLatestChange }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [cells, setCells] = useState<Record<string, Cell>>(() =>
    Object.fromEntries(
      initialRecords.map((r) => [
        cellKey(r.hour, r.screen_no),
        { tenths: toTenths(r.temp), created_at: r.created_at, updated_at: r.updated_at },
      ]),
    ),
  );
  // 줄을 통째로 채웠을 때 그 줄의 입력칸을 새 값으로 다시 만들기 위한 번호
  const [rowVersion, setRowVersion] = useState<Record<number, number>>({});
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [fillBusy, setFillBusy] = useState<number | null>(null);
  const [fillError, setFillError] = useState<string | null>(null);
  // 이 날짜에 기록하지 않는 시간대 (회색 줄로 보여 주고 입력을 막는다)
  const [skipped, setSkipped] = useState<Set<number>>(() => new Set(initialSkipped ?? []));
  const [skipBusy, setSkipBusy] = useState<number | null>(null);
  const canSkip = initialSkipped !== null;

  const currentHour = useSyncExternalStore(
    subscribeMinute,
    // 새벽 0~2시는 영업일의 끝(23시 다음)이라 24~26으로 센다. 그래야 "지금"이 첫 줄(07시)이 아니라 마지막 줄 쪽으로 간다.
    () => {
      const h = nowHour();
      return h < DAY_START_HOUR ? h + 24 : h;
    },
    () => -1,
  );

  function put(record: TemperatureRecord) {
    setCells((prev) => ({
      ...prev,
      [cellKey(record.hour, record.screen_no)]: {
        tenths: toTenths(record.temp),
        created_at: record.created_at,
        updated_at: record.updated_at,
      },
    }));
  }

  async function saveCell(hour: number, screen: number, tenths: number | null) {
    if (tenths === null) {
      await clearTemperature(supabase, { record_date: date, hour, screen_no: screen });
      setCells((prev) => {
        const next = { ...prev };
        delete next[cellKey(hour, screen)];
        return next;
      });
    } else {
      put(await saveTemperature(supabase, { record_date: date, hour, screen_no: screen, temp: fromTenths(tenths) }));
    }
  }

  const reportState = useCallback((key: string, state: SaveState) => {
    setFailed((prev) => {
      const has = prev.has(key);
      if ((state === "error") === has) return prev;
      const next = new Set(prev);
      if (state === "error") next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  /** 그 칸의 "직전 값": 같은 날 더 이른 시간대의 가장 가까운 기록, 없으면 이전 날짜의 마지막 값 */
  function prefillFor(hour: number, screen: number): number | null {
    for (let h = hour - 1; h >= HOURS[0]; h--) {
      if (skipped.has(h)) continue; // 기록 안 하는 시간대의 값은 직전 값으로 쓰지 않는다
      const c = cells[cellKey(h, screen)];
      if (c) return c.tenths;
    }
    return baseline[screen]?.tenths ?? null;
  }

  /** 줄의 빈 칸을 직전 값으로 한 번에 채워 저장한다. 매시 크게 안 변하므로, 채운 뒤 달라진 관만 ▲▼ 로 고치면 된다. */
  async function fillRow(hour: number) {
    const targets = SCREENS.map((s) => ({ screen: s, prefill: cells[cellKey(hour, s)] ? null : prefillFor(hour, s) })).filter(
      (t): t is { screen: (typeof SCREENS)[number]; prefill: number } => t.prefill !== null,
    );
    if (targets.length === 0 || fillBusy !== null) return;
    setFillBusy(hour);
    setFillError(null);
    try {
      const saved = await saveTemperatures(
        supabase,
        targets.map((t) => ({ record_date: date, hour, screen_no: t.screen, temp: fromTenths(t.prefill) })),
      );
      saved.forEach(put);
      setRowVersion((prev) => ({ ...prev, [hour]: (prev[hour] ?? 0) + 1 }));
      logEvent(supabase, "temp_fill", { hour, cells: saved.length });
    } catch {
      setFillError(`${hour}시 줄을 채우지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.`);
    } finally {
      setFillBusy(null);
    }
  }

  /** 그 시간대를 "기록 안 함"으로 바꾸거나 되돌린다. 이미 적은 값은 지우지 않고 가려 둘 뿐이라, 되돌리면 다시 보인다. */
  async function toggleSkip(hour: number) {
    if (skipBusy !== null) return;
    const next = !skipped.has(hour);
    setSkipBusy(hour);
    setFillError(null);
    try {
      await setHourSkipped(supabase, date, hour, next);
      setSkipped((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(hour);
        else copy.delete(hour);
        return copy;
      });
    } catch {
      setFillError(`${hour}시 줄을 바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.`);
    } finally {
      setSkipBusy(null);
    }
  }

  // 관별 가장 마지막 기록: 이 날짜의 가장 늦은 시간대 값, 없으면 이전 날짜의 마지막 값
  useEffect(() => {
    if (!onLatestChange) return;
    const latest: Record<number, LatestTemp> = {};
    for (const s of SCREENS) {
      const hour = [...HOURS].reverse().find((h) => cells[cellKey(h, s)]);
      if (hour !== undefined) latest[s] = { tenths: cells[cellKey(hour, s)].tenths, date, hour };
      else if (baseline[s]) latest[s] = baseline[s];
    }
    onLatestChange(latest);
  }, [cells, baseline, date, onLatestChange]);

  // 다음에 기록할 줄: 건너뛰지 않은 시간대 중, 빈 칸이 있고 직전 값도 있는 첫 줄
  const nextFillHour =
    HOURS.find(
      (h) => !skipped.has(h) && SCREENS.some((s) => !cells[cellKey(h, s)] && prefillFor(h, s) !== null),
    ) ?? null;

  // ───────── 보이는 구간: 다섯 줄만 보여 주고 나머지는 표 안에서 스크롤 ─────────
  // "기록 안 함" 시간대는 표에서 빼고(표 아래에 따로 모아 둔다), 남은 시간대만으로 줄을 센다.
  const activeHours = HOURS.filter((h) => !skipped.has(h));
  const skippedHours = HOURS.filter((h) => skipped.has(h));

  // 맨 위에 올 줄. 오늘이면 지금 시간대가 가운데 오도록 그 두 줄 위부터 시작한다.
  // 위나 아래에 줄이 모자라면(첫 시간대·마지막 시간대 근처) 지금을 포함한 다섯 줄이 보이게 당긴다.
  // 지금이 표에 없는 시각(기록 안 함, 07시 전, 23시 뒤)이면 그다음으로 가까운 시간대를 기준으로 삼는다.
  const startIndex = (() => {
    if (!isToday || activeHours.length <= VISIBLE_ROWS) return 0;
    let center = activeHours.findIndex((h) => h >= currentHour);
    if (center === -1) center = activeHours.length - 1;
    return Math.max(0, Math.min(center - Math.floor(VISIBLE_ROWS / 2), activeHours.length - VISIBLE_ROWS));
  })();
  const startHour = activeHours[startIndex] ?? null;

  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLTableSectionElement>(null);
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 화면이 스스로 스크롤하는 동안(자동 맞춤)은 그 스크롤을 "사용자가 만진 것"으로 세지 않기 위한 시각
  const autoScrollUntil = useRef(0);
  const startHourRef = useRef(startHour);
  useEffect(() => {
    startHourRef.current = startHour;
  }, [startHour]);

  // 표가 보여 줄 높이 = 제목 줄 + 다섯 줄. 실제 줄 높이를 재서 정확히 맞춘다.
  // 창이 좁아 가로 스크롤바가 생기면 그 두께만큼 더해 준다(안 그러면 마지막 줄이 가려진다).
  const [viewHeight, setViewHeight] = useState<number | null>(null);
  const activeCount = activeHours.length;
  const firstActiveHour = activeHours[0];
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const measure = () => {
      const head = headRef.current;
      const first = rowRefs.current[firstActiveHour];
      if (!head || !first) return;
      const rows = Math.min(VISIBLE_ROWS, activeCount);
      // offsetHeight - clientHeight = 테두리 + 가로 스크롤바 두께
      const extra = box.offsetHeight - box.clientHeight;
      setViewHeight(head.offsetHeight + first.offsetHeight * rows + extra);
    };
    measure();
    // 창 너비가 바뀌어 가로 스크롤바가 생기거나 없어지면 다시 잰다
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [activeCount, firstActiveHour]);

  /** 기본 위치(지금 시간대가 가운데)로 스크롤한다 */
  const scrollToDefault = useCallback((smooth: boolean) => {
    const box = scrollRef.current;
    const head = headRef.current;
    const row = startHourRef.current === null ? null : rowRefs.current[startHourRef.current];
    if (!box || !head || !row) return;
    autoScrollUntil.current = performance.now() + 1500;
    box.scrollTo({ top: row.offsetTop - head.offsetHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  /**
   * 표를 건드릴 때마다(스크롤·입력·클릭) 부른다. 마지막으로 건드린 뒤 60초가 지나면 지금 시간대로 돌아간다.
   * 입력하는 도중에 화면이 움직이면 안 되므로 "스크롤한 뒤 60초"가 아니라 "마지막 조작 뒤 60초"로 잰다.
   * 지난 날짜를 볼 때는 돌아갈 "지금"이 없으니 하지 않는다.
   */
  const markActivity = useCallback(() => {
    if (!isToday) return;
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      idleTimer.current = null;
      scrollToDefault(true);
    }, RETURN_AFTER_MS);
  }, [isToday, scrollToDefault]);

  useEffect(
    () => () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    },
    [],
  );

  // 처음 열 때, 그리고 시간이 바뀌어(예: 20시 → 21시) 기본 위치가 달라질 때 자동으로 맞춘다.
  // 단, 사용자가 방금 표를 만지고 있었다면(타이머가 돌고 있으면) 끼어들지 않고 60초 규칙에 맡긴다.
  const firstScroll = useRef(true);
  useEffect(() => {
    if (viewHeight === null) return;
    if (idleTimer.current) return;
    scrollToDefault(!firstScroll.current);
    firstScroll.current = false;
  }, [startHour, viewHeight, scrollToDefault]);

  return (
    <section aria-labelledby="temp-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="temp-title" className="text-title font-bold">
          상영관 온도
        </h2>
        <p className="text-label text-text-3">
          단위 ℃ · 흐린 숫자는 직전 값(아직 기록 전) · ▲▼ 또는 ↑↓ 키로 0.1도씩 · 직접 입력도 가능
        </p>
      </div>
      <p className="-mt-1 text-label text-text-3">
        {isToday
          ? "지금 시간대와 그 앞뒤 두 줄씩 보입니다. 다른 시간대는 표 안에서 스크롤하세요. 60초 동안 손대지 않으면 지금 시간대로 돌아옵니다."
          : "다섯 줄씩 보입니다. 다른 시간대는 표 안에서 스크롤하세요."}
      </p>

      {(failed.size > 0 || fillError) && (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-label text-need-t">
          {fillError ??
            `저장하지 못한 칸이 ${failed.size}개 있습니다(빨간 테두리). 스크롤해서 확인해 주세요. 입력한 값은 그대로 있고 자동으로 다시 시도합니다.`}
        </p>
      )}

      <div
        ref={scrollRef}
        onScroll={() => {
          // 자동 맞춤으로 움직이는 중의 스크롤은 사용자의 조작이 아니다
          if (performance.now() > autoScrollUntil.current) markActivity();
        }}
        onPointerDown={markActivity}
        onKeyDown={markActivity}
        onInput={markActivity}
        tabIndex={-1}
        // 높이를 재기 전(첫 화면)에만 대략의 최대 높이를 두고, 잰 뒤에는 다섯 줄에 딱 맞는 높이를 쓴다
        style={viewHeight === null ? undefined : { height: viewHeight }}
        className={`scroll-always overflow-x-auto rounded-md border border-border ${viewHeight === null ? "max-h-72" : ""}`}
      >
        <table className="w-full border-separate border-spacing-0 text-body">
          <thead ref={headRef}>
            <tr className="text-label text-text-2">
              <th scope="col" className="sticky top-0 z-10 w-16 border-b border-border bg-surface-2 px-2 py-2 text-left font-semibold">
                시각
              </th>
              {SCREENS.map((s) => (
                <th
                  key={s}
                  scope="col"
                  className="sticky top-0 z-10 border-b border-border bg-surface-2 px-1 py-2 text-center font-semibold"
                >
                  {s}관
                </th>
              ))}
              <th scope="col" className="sticky top-0 z-10 w-72 border-b border-border bg-surface-2 px-2 py-2 text-left font-semibold">
                기록 시각
              </th>
            </tr>
          </thead>
          <tbody>
            {activeHours.map((hour) => {
              // "직전 값으로 채우기" 는 다음에 기록할 줄(처음 만나는 빈 줄)과 지금 시간대 줄에만 보여 준다.
              // 빈 줄마다 다 보이면 버튼이 열 몇 개씩 늘어서서 어지럽다.
              const rowCells = SCREENS.map((s) => cells[cellKey(hour, s)]);
              const filled = rowCells.filter(Boolean) as Cell[];
              const fillable = SCREENS.some((s) => !cells[cellKey(hour, s)] && prefillFor(hour, s) !== null);
              const canFill = fillable && (hour === nextFillHour || (isToday && hour === currentHour));
              // 줄에서 가장 늦게 고친 시각 = 이 시간대를 마지막으로 기록한 때
              const last = filled.reduce<string | null>(
                (latest, c) => (latest === null || c.updated_at > latest ? c.updated_at : latest),
                null,
              );
              const isNow = isToday && hour === currentHour;
              const cellBorder = "border-b border-border";

              return (
                <tr
                  key={hour}
                  ref={(el) => {
                    rowRefs.current[hour] = el;
                  }}
                  className={`h-12 ${isNow ? "bg-plan-bg" : "bg-surface"}`}
                >
                  <th scope="row" className={`num px-2 text-left font-semibold whitespace-nowrap ${cellBorder}`}>
                    {String(hour).padStart(2, "0")}:00
                    {isNow && <span className="ml-1 text-label font-semibold text-plan-t">지금</span>}
                  </th>
                  {SCREENS.map((s) => (
                    <td key={s} className={`px-1 ${cellBorder}`}>
                      <TempCell
                        key={`${hour}-${s}-${rowVersion[hour] ?? 0}`}
                        hour={hour}
                        screen={s}
                        saved={cells[cellKey(hour, s)]?.tenths ?? null}
                        prefill={prefillFor(hour, s)}
                        onSave={saveCell}
                        onState={reportState}
                      />
                    </td>
                  ))}
                  <td className={`px-2 ${cellBorder}`}>
                    {/* 한 줄 높이를 고정해야 다섯 줄이 정확히 보이므로 줄바꿈하지 않는다 */}
                    <div className="flex items-center gap-x-2 whitespace-nowrap">
                      {last && (
                        <span className="num text-meta text-text-3" title="이 시간대를 마지막으로 기록(수정)한 시각">
                          {toTimeString(last)} 기록{filled.length < SCREENS.length ? ` (${filled.length}/7)` : ""}
                        </span>
                      )}
                      {canFill && (
                        <button
                          type="button"
                          onClick={() => fillRow(hour)}
                          disabled={fillBusy !== null}
                          className="rounded-sm border border-border-strong bg-surface px-1.5 py-0.5 text-label font-medium hover:bg-surface-2 disabled:opacity-50"
                        >
                          {fillBusy === hour ? "채우는 중…" : "직전 값으로 채우기"}
                        </button>
                      )}
                      {canSkip && (
                        <button
                          type="button"
                          onClick={() => toggleSkip(hour)}
                          disabled={skipBusy !== null}
                          title="이 날짜에만 이 시간대를 기록하지 않는 것으로 표시합니다"
                          className="ml-auto rounded-sm px-1.5 py-0.5 text-label text-text-3 hover:bg-surface-2 hover:text-text disabled:opacity-50"
                        >
                          {skipBusy === hour ? "바꾸는 중…" : "기록 안 함"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* "기록 안 함"으로 뺀 시간대는 표에 줄로 두지 않고 여기에 모아 둔다. 누르면 다시 표로 돌아온다. */}
      {skippedHours.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-label text-text-2">
          <span className="font-semibold">이 날 기록 안 하는 시간대</span>
          {skippedHours.map((hour) => {
            const kept = SCREENS.filter((s) => cells[cellKey(hour, s)]).length;
            return (
              <button
                key={hour}
                type="button"
                onClick={() => toggleSkip(hour)}
                disabled={skipBusy !== null}
                title={`다시 기록하기${kept > 0 ? ` (적어 둔 값 ${kept}칸이 다시 보입니다)` : ""}`}
                className="num inline-flex h-6 items-center gap-1 rounded-sm border border-border-strong bg-surface-2 px-1.5 text-text-2 hover:bg-surface hover:text-text disabled:opacity-50"
              >
                {String(hour).padStart(2, "0")}:00
                <span aria-hidden="true" className="text-text-3">
                  {skipBusy === hour ? "…" : "↩"}
                </span>
              </button>
            );
          })}
          <span className="text-text-3">시각을 누르면 다시 기록합니다</span>
        </div>
      )}
    </section>
  );
}

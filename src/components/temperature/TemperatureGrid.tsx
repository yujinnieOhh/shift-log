"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
import { nowHour, toTimeString } from "@/lib/date";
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

/** 지금 몇 시인지(KST)를 1분마다 확인한다. 시간이 바뀌면 강조 줄이 따라 옮겨 간다. */
function subscribeMinute(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
}

/**
 * 온도 기록 표. 행 = 시간대(08~23시), 열 = 1~7관.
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
    () => nowHour(),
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

      {(failed.size > 0 || fillError) && (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-label text-need-t">
          {fillError ??
            `저장하지 못한 칸이 ${failed.size}개 있습니다(빨간 테두리). 입력한 값은 화면에 그대로 있고 자동으로 다시 시도합니다.`}
        </p>
      )}

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="bg-surface-2 text-label text-text-2">
              <th scope="col" className="w-16 px-2 py-2 text-left font-semibold">
                시각
              </th>
              {SCREENS.map((s) => (
                <th key={s} scope="col" className="px-1 py-2 text-center font-semibold">
                  {s}관
                </th>
              ))}
              <th scope="col" className="w-72 px-2 py-2 text-left font-semibold">
                기록 시각
              </th>
            </tr>
          </thead>
          <tbody>
            {HOURS.map((hour) => {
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
              const isSkipped = skipped.has(hour);
              const isNow = isToday && hour === currentHour && !isSkipped;
              const hourLabel = `${String(hour).padStart(2, "0")}:00`;

              if (isSkipped) {
                return (
                  <tr key={hour} className="border-t border-border bg-surface-2 text-text-3">
                    <th scope="row" className="num px-2 py-1 text-left font-semibold line-through">
                      {hourLabel}
                    </th>
                    <td colSpan={SCREENS.length} className="px-2 py-1 text-center text-label">
                      이 날은 기록 안 함{filled.length > 0 ? ` (적어 둔 값 ${filled.length}칸은 보관 중)` : ""}
                    </td>
                    <td className="px-2 py-1">
                      <button
                        type="button"
                        onClick={() => toggleSkip(hour)}
                        disabled={skipBusy !== null}
                        className="rounded-sm border border-border-strong bg-surface px-1.5 py-0.5 text-label font-medium text-text hover:bg-surface-2 disabled:opacity-50"
                      >
                        {skipBusy === hour ? "바꾸는 중…" : "다시 기록"}
                      </button>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={hour} className={`border-t border-border ${isNow ? "bg-plan-bg" : "bg-surface"}`}>
                  <th scope="row" className="num px-2 py-1.5 text-left font-semibold">
                    {hourLabel}
                    {isNow && <span className="ml-1 text-label font-semibold text-plan-t">지금</span>}
                  </th>
                  {SCREENS.map((s) => (
                    <td key={s} className="px-1 py-1.5">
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
                  <td className="px-2 py-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
    </section>
  );
}

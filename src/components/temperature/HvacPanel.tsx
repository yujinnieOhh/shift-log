"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  SCREENS,
  addAirconEvents,
  deleteAirconEvents,
  updateAirconEvent,
  formatTenths,
  type AirconEvent,
  type LatestTemp,
} from "@/lib/db/temperature";
import { buildIntervals, byHappened, formatMinutes, lastEvent, type Interval } from "@/lib/hvac";
import { logEvent } from "@/lib/db/usage";
import { formatChangedAt, formatShortDate, kstDateTime, kstDayRange, nowTime, toDateString, toTimeString } from "@/lib/date";
import { Modal } from "@/components/Modal";

type Props = {
  /** 지금 보고 있는 날짜 "YYYY-MM-DD" (KST) */
  date: string;
  today: string;
  /** 이 날짜의 켜고 끈 기록 */
  initialDayEvents: AirconEvent[];
  /** 이 날짜가 시작되기 직전의 관별 마지막 기록 (0시에 이미 켜져 있었는지 알기 위해) */
  initialBefore: AirconEvent[];
  /** 관별 가장 마지막 온도 기록. 현황에서 관 이름에 마우스를 올리면 보여 준다. */
  latestTemps: Record<number, LatestTemp>;
  /** 현황과 관별 가동 기록 사이에 넣을 내용 (상영관 온도 표) */
  children?: React.ReactNode;
};

const TIME = /^\d{2}:\d{2}$/;
const list = (screens: number[]) => (screens.length === 0 ? "없음" : `${screens.join(" · ")}관`);

/**
 * 현황의 관 버튼.
 * - 누르면 그 관을 바로 켜거나 끈다(지금 시각으로 기록). 시각을 고쳐 넣어야 하면 "가동 관 변경"을 쓴다.
 * - 마우스를 올리거나 키보드로 포커스를 주면 그 관의 가장 마지막 온도 기록을 보여 준다.
 *   켤지 끌지 정할 때 온도 표까지 내려가지 않고 온도를 바로 확인하려는 용도다.
 */
function ScreenChip({
  screen,
  on,
  latest,
  today,
  busy,
  onToggle,
}: {
  screen: number;
  on: boolean;
  latest?: LatestTemp;
  today: string;
  busy: boolean;
  onToggle: () => void;
}) {
  const tipId = `screen-temp-${screen}`;
  const when = latest
    ? `${latest.date === today ? "" : `${formatShortDate(latest.date, today)} `}${String(latest.hour).padStart(2, "0")}시 기록`
    : null;
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        aria-label={`${screen}관 ${on ? "켜짐, 누르면 끄기" : "꺼짐, 누르면 켜기"}`}
        aria-describedby={tipId}
        className={`num inline-flex h-6 items-center rounded-sm border px-1.5 font-semibold disabled:cursor-wait disabled:opacity-50 ${
          on
            ? "border-done-bd bg-done-bg text-done-t hover:border-done-solid"
            : "border-border-strong bg-surface text-text-2 hover:border-text-3 hover:text-text"
        }`}
      >
        {screen}관
      </button>
      <span
        id={tipId}
        role="tooltip"
        className="pointer-events-none absolute top-full left-1/2 z-20 mt-1 hidden w-max -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-label text-on-ink shadow-md group-focus-within:block group-hover:block"
      >
        {latest ? (
          <>
            <span className="num font-bold">{formatTenths(latest.tenths)}℃</span>
            <span className="ml-1 opacity-80">({when})</span>
          </>
        ) : (
          "온도 기록 없음"
        )}
      </span>
    </span>
  );
}

/**
 * 냉난방 현황과 기록.
 *
 * 화면은 두 부분으로 나뉜다.
 * 1. 현황 + 바꾸기(오늘만): 지금 켜진 관 / 꺼진 관을 모아 보여 준다.
 *    - 관 버튼을 누르면 그 관 하나를 지금 시각으로 바로 켜고 끈다.
 *    - "가동 관 변경"에서는 여러 관을 체크로 한꺼번에 고르고, 실제로 바꾼 시각을 고쳐 넣을 수 있다.
 *      체크를 바꾼 관만 기록이 생긴다(켜져 있던 관의 체크를 빼면 "끔", 꺼져 있던 관을 체크하면 "켬", 그대로 둔 관은 아무 일 없음).
 * 2. 관별 가동 기록: 켜고 끈 일을 시간순 목록이 아니라 관마다 "11:02–11:12 · 12:09–12:40" 구간으로 묶어 보여 준다.
 *
 * 기록마다 시각이 두 개다. 작동 시각(실제로 켜고 끈 때, 고칠 수 있음)과 입력 시각(적은 때, 자동).
 */
export function HvacPanel({ date, today, initialDayEvents, initialBefore, latestTemps, children }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const isToday = date === today;

  const [dayEvents, setDayEvents] = useState(initialDayEvents);
  const before = useMemo(() => {
    const map: Record<number, AirconEvent> = {};
    for (const ev of initialBefore) map[ev.screen_no] = ev;
    return map;
  }, [initialBefore]);

  // "지금"이 필요한 계산(가동 중 구간의 길이)은 1분마다 다시 한다.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { dayStartMs, dayEndMs } = useMemo(() => {
    const { from, to } = kstDayRange(date);
    return { dayStartMs: Date.parse(from), dayEndMs: Date.parse(to) };
  }, [date]);

  /** 관별: 이 날짜의 기록, 가동 구간, 지금(또는 그 날 끝) 켜져 있는지 */
  const perScreen = useMemo(
    () =>
      SCREENS.map((screen) => {
        const events = dayEvents.filter((e) => e.screen_no === screen);
        const onAtStart = before[screen]?.is_on ?? false;
        const last = lastEvent(events) ?? before[screen] ?? null;
        const intervals = buildIntervals(events, onAtStart, dayStartMs, isToday ? nowMs : dayEndMs);
        const totalMs = intervals.reduce((sum, iv) => sum + (iv.toMs - iv.fromMs), 0);
        return { screen, intervals, totalMs, on: last?.is_on ?? false };
      }),
    [dayEvents, before, dayStartMs, dayEndMs, isToday, nowMs],
  );
  const onScreens = perScreen.filter((p) => p.on).map((p) => p.screen);
  const offScreens = perScreen.filter((p) => !p.on).map((p) => p.screen);

  function upsertEvents(saved: AirconEvent[]) {
    setDayEvents((prev) => {
      const ids = new Set(saved.map((e) => e.id));
      const inDay = saved.filter((e) => toDateString(new Date(e.happened_at)) === date);
      return [...prev.filter((e) => !ids.has(e.id)), ...inDay].sort(byHappened);
    });
  }

  // ───────── 관 버튼으로 바로 켜기/끄기 (오늘만) ─────────
  const [toggling, setToggling] = useState<Set<number>>(new Set());
  const [toggleError, setToggleError] = useState<string | null>(null);

  async function toggleScreen(screen: number, on: boolean) {
    if (toggling.has(screen)) return;
    setToggling((prev) => new Set(prev).add(screen));
    setToggleError(null);
    try {
      const saved = await addAirconEvents(supabase, [
        { id: crypto.randomUUID(), screen_no: screen, is_on: !on, happened_at: new Date().toISOString() },
      ]);
      upsertEvents(saved);
      logEvent(supabase, "hvac_change", { on: on ? 0 : 1, off: on ? 1 : 0, backdated: false, via: "chip" });
    } catch {
      setToggleError(`${screen}관을 ${on ? "끄지" : "켜지"} 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.`);
    } finally {
      setToggling((prev) => {
        const next = new Set(prev);
        next.delete(screen);
        return next;
      });
    }
  }

  // ───────── 가동 관 변경 (드롭다운, 오늘만) ─────────
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState<Set<number>>(new Set());
  const [pickTime, setPickTime] = useState("");
  const [pickDefault, setPickDefault] = useState("");
  const [pickBusy, setPickBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerButtonRef = useRef<HTMLButtonElement>(null);

  function openPicker() {
    const now = nowTime();
    setDraft(new Set(onScreens)); // 지금 켜진 관이 체크된 상태로 연다
    setPickTime(now);
    setPickDefault(now);
    setPickError(null);
    setPickerOpen(true);
  }

  // 바깥을 누르거나 Esc 를 누르면 닫는다
  useEffect(() => {
    if (!pickerOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerOpen(false);
        pickerButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  // 전체: 모두 체크돼 있으면 전부 빼고, 하나라도 빠져 있으면 전부 체크한다(이미 체크된 관은 그대로).
  const allChecked = SCREENS.every((s) => draft.has(s));
  function toggleAll() {
    setDraft(allChecked ? new Set() : new Set(SCREENS));
  }

  const toOn = SCREENS.filter((s) => draft.has(s) && !onScreens.includes(s));
  const toOff = SCREENS.filter((s) => !draft.has(s) && onScreens.includes(s));

  async function applyPicker(e: React.FormEvent) {
    e.preventDefault();
    if (pickBusy) return;
    if (toOn.length + toOff.length === 0) {
      setPickerOpen(false);
      return;
    }
    if (!TIME.test(pickTime)) {
      setPickError("시각을 입력해 주세요.");
      return;
    }
    // 시각을 건드리지 않았으면 "지금 이 순간"(초까지)을 쓴다. 같은 분 안에 켰다 껐다 해도 순서가 뒤바뀌지 않는다.
    const clickedAt = new Date();
    const happenedAt = pickTime === pickDefault ? clickedAt.toISOString() : kstDateTime(date, pickTime);
    if (Date.parse(happenedAt) > clickedAt.getTime() + 60_000) {
      setPickError("아직 오지 않은 시각입니다. 실제로 켜거나 끈 시각을 넣어 주세요.");
      return;
    }
    setPickBusy(true);
    setPickError(null);
    try {
      const saved = await addAirconEvents(supabase, [
        ...toOn.map((s) => ({ id: crypto.randomUUID(), screen_no: s, is_on: true, happened_at: happenedAt })),
        ...toOff.map((s) => ({ id: crypto.randomUUID(), screen_no: s, is_on: false, happened_at: happenedAt })),
      ]);
      upsertEvents(saved);
      setPickerOpen(false);
      // backdated: 지금 시각이 아니라 "조금 전 시각"으로 고쳐서 넣었는지
      logEvent(supabase, "hvac_change", { on: toOn.length, off: toOff.length, backdated: pickTime !== pickDefault });
    } catch {
      setPickError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
    } finally {
      setPickBusy(false);
    }
  }

  // ───────── 가동 구간 고치기 / 추가 ─────────
  type EditForm =
    | { kind: "edit"; screen: number; interval: Interval }
    | { kind: "add"; screen: number };
  const [form, setForm] = useState<EditForm | null>(null);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function openEdit(screen: number, interval: Interval) {
    setForm({ kind: "edit", screen, interval });
    setStartTime(interval.start ? toTimeString(interval.start.happened_at) : "");
    setEndTime(interval.end ? toTimeString(interval.end.happened_at) : "");
    setFormError(null);
  }

  function openAdd() {
    setForm({ kind: "add", screen: 1 });
    setStartTime("");
    setEndTime("");
    setFormError(null);
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form || formBusy) return;

    const hasStart = form.kind === "add" || form.interval.start !== null;
    const hasEnd = form.kind === "add" ? endTime !== "" : form.interval.end !== null;
    if ((hasStart && !TIME.test(startTime)) || (hasEnd && !TIME.test(endTime))) {
      setFormError("시각을 입력해 주세요.");
      return;
    }
    const startAt = hasStart ? kstDateTime(date, startTime) : null;
    const endAt = hasEnd ? kstDateTime(date, endTime) : null;
    if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) {
      setFormError("끈 시각이 켠 시각보다 뒤여야 합니다.");
      return;
    }
    const latestAllowed = new Date().getTime() + 60_000;
    if ([startAt, endAt].some((t) => t && Date.parse(t) > latestAllowed)) {
      setFormError("아직 오지 않은 시각입니다.");
      return;
    }

    setFormBusy(true);
    setFormError(null);
    try {
      if (form.kind === "add") {
        const events = [{ id: crypto.randomUUID(), screen_no: form.screen, is_on: true, happened_at: startAt! }];
        if (endAt) events.push({ id: crypto.randomUUID(), screen_no: form.screen, is_on: false, happened_at: endAt });
        upsertEvents(await addAirconEvents(supabase, events));
      } else {
        const saved: AirconEvent[] = [];
        const { start, end } = form.interval;
        if (start && startAt && toTimeString(start.happened_at) !== startTime) {
          saved.push(await updateAirconEvent(supabase, start.id, { happened_at: startAt }));
        }
        if (end && endAt && toTimeString(end.happened_at) !== endTime) {
          saved.push(await updateAirconEvent(supabase, end.id, { happened_at: endAt }));
        }
        upsertEvents(saved);
      }
      setForm(null);
    } catch {
      setFormError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setFormBusy(false);
    }
  }

  async function deleteInterval() {
    if (form?.kind !== "edit" || formBusy) return;
    const ids = [form.interval.start?.id, form.interval.end?.id].filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await deleteAirconEvents(supabase, ids);
      setDayEvents((prev) => prev.filter((e) => !ids.includes(e.id)));
      setForm(null);
    } catch {
      setFormError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setFormBusy(false);
    }
  }

  const intervalLabel = (iv: Interval) =>
    `${iv.start ? toTimeString(iv.start.happened_at) : "전날부터"}–${
      iv.end ? toTimeString(iv.end.happened_at) : isToday ? "가동 중" : "다음 날로 이어짐"
    }`;

  const editing = form?.kind === "edit" ? form.interval : null;

  const chips = (screens: number[], on: boolean) =>
    screens.length === 0 ? (
      <span className="text-text-3">없음</span>
    ) : (
      <span className="flex flex-wrap gap-1">
        {screens.map((s) => (
          <ScreenChip
            key={s}
            screen={s}
            on={on}
            latest={latestTemps[s]}
            today={today}
            busy={toggling.has(s)}
            onToggle={() => toggleScreen(s, on)}
          />
        ))}
      </span>
    );

  return (
    <>
      {/* ── 냉난방 현황 + 바꾸기 (오늘만) ── */}
      {isToday && (
        <section aria-labelledby="hvac-title" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="hvac-title" className="text-title font-bold">
              냉난방
            </h2>
            <p className="text-label text-text-3">관을 누르면 바로 켜고 끕니다 · 마우스를 올리면 마지막 온도가 보입니다</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-surface px-3 py-2.5 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="rounded-sm bg-done-solid px-1.5 py-0.5 text-label font-bold text-white">ON</span>
              {chips(onScreens, true)}
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-sm border border-border-strong px-1.5 py-0.5 text-label font-bold text-text-2">OFF</span>
              {chips(offScreens, false)}
            </div>

            <div ref={pickerRef} className="relative ml-auto">
              <button
                ref={pickerButtonRef}
                type="button"
                onClick={() => (pickerOpen ? setPickerOpen(false) : openPicker())}
                aria-expanded={pickerOpen}
                aria-controls="hvac-picker"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 font-semibold text-on-ink hover:bg-ink-hover"
              >
                가동 관 변경
                <span aria-hidden="true" className="text-[10px]">
                  {pickerOpen ? "▲" : "▼"}
                </span>
              </button>

              {pickerOpen && (
                <form
                  id="hvac-picker"
                  onSubmit={applyPicker}
                  className="absolute top-full right-0 z-20 mt-1 flex w-80 flex-col gap-3 rounded-md border border-border-strong bg-surface p-3 shadow-md"
                >
                  <fieldset className="flex flex-col gap-1.5">
                    <legend className="mb-1.5 text-label font-semibold text-text-2">
                      켜 둘 관에 체크하세요 (체크를 빼면 꺼집니다)
                    </legend>
                    <button
                      type="button"
                      onClick={toggleAll}
                      aria-pressed={allChecked}
                      title={allChecked ? "모두 끄기" : "모두 켜기"}
                      className={`mb-0.5 flex h-8 items-center justify-center gap-1.5 rounded-md border font-semibold ${
                        allChecked
                          ? "border-done-bd bg-done-bg text-done-t"
                          : "border-border-strong bg-surface text-text-2 hover:bg-surface-2"
                      }`}
                    >
                      <span aria-hidden="true">{allChecked ? "☑" : "☐"}</span>
                      전체
                    </button>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SCREENS.map((s) => {
                        const checked = draft.has(s);
                        return (
                          <label
                            key={s}
                            className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-2 font-semibold ${
                              checked ? "border-done-bd bg-done-bg text-done-t" : "border-border-strong bg-surface text-text-2"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setDraft((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(s)) next.delete(s);
                                  else next.add(s);
                                  return next;
                                })
                              }
                              className="h-4 w-4 accent-done-solid"
                            />
                            {s}관
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <p aria-live="polite" className="rounded-sm bg-surface-2 px-2 py-1.5 text-label">
                    {toOn.length + toOff.length === 0 ? (
                      <span className="text-text-3">바뀌는 관이 없습니다.</span>
                    ) : (
                      <>
                        {toOn.length > 0 && <span className="font-semibold text-done-t">켜기 {list(toOn)}</span>}
                        {toOn.length > 0 && toOff.length > 0 && <span className="text-text-3"> / </span>}
                        {toOff.length > 0 && <span className="font-semibold text-text">끄기 {list(toOff)}</span>}
                      </>
                    )}
                  </p>

                  <label className="flex items-center gap-2">
                    <span className="text-label font-semibold text-text-2">실제로 바꾼 시각</span>
                    <input
                      type="time"
                      value={pickTime}
                      onChange={(e) => setPickTime(e.target.value)}
                      required
                      className="num h-8 rounded-md border border-border-strong bg-surface px-2"
                    />
                  </label>
                  <p className="-mt-2 text-meta text-text-3">지금 시각이 들어가 있습니다. 조금 전에 바꿨다면 그 시각으로 고치세요.</p>

                  {pickError && (
                    <p role="alert" className="text-label text-need-t">
                      {pickError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(false)}
                      disabled={pickBusy}
                      className="h-8 rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2 disabled:opacity-50"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      disabled={pickBusy || toOn.length + toOff.length === 0}
                      className="h-8 rounded-md bg-ink px-3 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-40"
                    >
                      {pickBusy ? "저장 중…" : "적용"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
          {toggleError && (
            <p role="alert" className="text-label text-need-t">
              {toggleError}
            </p>
          )}
        </section>
      )}

      {/* ── 가운데: 상영관 온도 표 ── */}
      {children}

      {/* ── 관별 가동 기록 (온도 표 아래) ── */}
      <section aria-labelledby="hvac-log-title" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="hvac-log-title" className="text-title font-bold">
            냉난방 관별 가동 기록 <span className="num text-label font-semibold text-text-3">{formatShortDate(date, today)}</span>
          </h2>
          <span className="text-label text-text-3">구간을 누르면 시각을 고치거나 지울 수 있습니다</span>
          <button
            type="button"
            onClick={openAdd}
            className="ml-auto rounded-sm border border-border-strong bg-surface px-1.5 py-0.5 text-label font-medium hover:bg-surface-2"
          >
            ＋ 구간 직접 추가
          </button>
        </div>
        <ul className="overflow-hidden rounded-md border border-border">
          {perScreen.map(({ screen, intervals, totalMs }) => (
            <li key={screen} className="flex items-baseline gap-3 px-3 py-1.5 odd:bg-surface even:bg-surface-2">
              <span className="w-10 shrink-0 font-bold">{screen}관</span>
              {intervals.length === 0 ? (
                <span className="min-w-0 flex-1 text-text-3">–</span>
              ) : (
                <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {intervals.map((iv, i) => (
                    <button
                      key={iv.start?.id ?? iv.end?.id ?? i}
                      type="button"
                      onClick={() => openEdit(screen, iv)}
                      title="시각 고치기 · 지우기"
                      className={`num rounded-sm border px-1.5 py-0.5 font-semibold hover:border-ink ${
                        iv.end ? "border-border-strong bg-surface" : "border-done-bd bg-done-bg text-done-t"
                      }`}
                    >
                      {intervalLabel(iv)}
                    </button>
                  ))}
                </span>
              )}
              {/* 1분이 안 되는 합계("0분")는 보여 주지 않는다 */}
              {totalMs >= 30_000 && (
                <span className="num shrink-0 text-meta text-text-3">합계 {formatMinutes(totalMs)}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* ── 구간 고치기 / 추가 창 ── */}
      <Modal
        open={form !== null}
        onClose={() => !formBusy && setForm(null)}
        labelledBy="hvac-form-title"
        className="w-[min(24rem,calc(100vw-2rem))]"
      >
        <form onSubmit={submitForm} className="flex flex-col gap-3">
          <h2 id="hvac-form-title" className="text-title font-bold">
            {form?.kind === "add"
              ? `가동 구간 추가 (${formatShortDate(date, today)})`
              : `${form?.screen}관 가동 구간 고치기`}
          </h2>

          {form?.kind === "add" && (
            <label className="flex items-center gap-2">
              <span className="w-16 text-label font-semibold text-text-2">상영관</span>
              <select
                value={form.screen}
                onChange={(e) => setForm({ kind: "add", screen: Number(e.target.value) })}
                className="h-9 rounded-md border border-border-strong bg-surface px-2"
              >
                {SCREENS.map((s) => (
                  <option key={s} value={s}>
                    {s}관
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2">
            <span className="w-16 text-label font-semibold text-text-2">켠 시각</span>
            {form?.kind === "edit" && !editing?.start ? (
              <span className="text-text-2">전날부터 켜져 있었습니다</span>
            ) : (
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                autoFocus
                required
                className="num h-9 rounded-md border border-border-strong bg-surface px-2"
              />
            )}
          </label>

          <label className="flex items-center gap-2">
            <span className="w-16 text-label font-semibold text-text-2">끈 시각</span>
            {form?.kind === "edit" && !editing?.end ? (
              <span className="text-text-2">
                {isToday ? "아직 켜져 있습니다. 끌 때는 ‘가동 관 변경’에서 체크를 빼세요." : "이 날 안에 끈 기록이 없습니다"}
              </span>
            ) : (
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required={form?.kind === "edit"}
                className="num h-9 rounded-md border border-border-strong bg-surface px-2"
              />
            )}
          </label>
          {form?.kind === "add" && (
            <p className="-mt-1 text-meta text-text-3">끈 시각을 비워 두면 아직 켜져 있는 것으로 기록됩니다.</p>
          )}

          {editing && (
            <p className="text-meta text-text-3">
              입력한 때:{" "}
              {[
                editing.start && `켠 기록 ${formatChangedAt(editing.start.created_at, date)}`,
                editing.end && `끈 기록 ${formatChangedAt(editing.end.created_at, date)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}

          {formError && (
            <p role="alert" className="text-label text-need-t">
              {formError}
            </p>
          )}

          <div className="flex items-center gap-2">
            {form?.kind === "edit" && (
              <button
                type="button"
                onClick={deleteInterval}
                disabled={formBusy}
                className="h-9 rounded-md border border-need-bd px-3 font-medium text-need-t hover:bg-need-bg disabled:opacity-50"
              >
                이 구간 지우기
              </button>
            )}
            <button
              type="button"
              onClick={() => setForm(null)}
              disabled={formBusy}
              className="ml-auto h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2 disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
            >
              {formBusy ? "저장 중…" : "저장"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

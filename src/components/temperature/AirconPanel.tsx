"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  SCREENS,
  addAirconEvent,
  deleteAirconEvent,
  updateAirconEvent,
  type AirconEvent,
} from "@/lib/db/temperature";
import { formatChangedAt, formatShortDate, kstDateTime, nowTime, toDateString, toTimeString } from "@/lib/date";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Modal";

type Props = {
  /** 지금 보고 있는 날짜 "YYYY-MM-DD" (KST). 새 기록의 날짜가 된다. */
  date: string;
  today: string;
  /** 이 날짜에 켜거나 끈 기록 */
  initialDayEvents: AirconEvent[];
  /** 관별 가장 마지막 기록(= 지금 상태). 전체 날짜 기준. */
  initialLatest: AirconEvent[];
};

/** 시각 입력 창이 다루는 일: 새로 켜기/끄기, 또는 기존 기록의 시각 고치기 */
type TimeForm =
  | { kind: "add"; screen: number; isOn: boolean; id: string }
  | { kind: "edit"; event: AirconEvent };

const byTime = (a: AirconEvent, b: AirconEvent) => a.happened_at.localeCompare(b.happened_at);

/**
 * 에어컨 켜짐/꺼짐.
 *
 * 켜고 끈 일을 한 건씩 기록으로 남긴다. 기록마다 시각이 두 개다.
 * - 작동 시각(happened_at): 실제로 켜거나 끈 때. 입력할 때 정하고 나중에 고칠 수 있다.
 * - 입력 시각(created_at): 이 기록을 적은 때. 자동으로 남는다.
 * 12:15 에 켠 것을 12:32 에 적어도 "12:15 에 켬"으로 남길 수 있다.
 * 관별 "지금 상태"는 작동 시각이 가장 늦은 기록으로 정한다.
 */
export function AirconPanel({ date, today, initialDayEvents, initialLatest }: Props) {
  const supabase = useMemo(() => createClient(), []);
  // 화면이 아는 기록 전부(이 날짜의 기록 + 관별 마지막 기록). id 로 중복을 없앤다.
  const [events, setEvents] = useState<AirconEvent[]>(() => {
    const byId = new Map([...initialLatest, ...initialDayEvents].map((e) => [e.id, e]));
    return [...byId.values()];
  });

  const [form, setForm] = useState<TimeForm | null>(null);
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AirconEvent | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isToday = date === today;

  /** 관별 지금 상태 = 작동 시각이 가장 늦은 기록 */
  const latest = useMemo(() => {
    const map: Record<number, AirconEvent> = {};
    for (const ev of events) {
      const cur = map[ev.screen_no];
      if (!cur || ev.happened_at > cur.happened_at) map[ev.screen_no] = ev;
    }
    return map;
  }, [events]);

  const dayEvents = useMemo(
    () => events.filter((e) => toDateString(new Date(e.happened_at)) === date).sort(byTime),
    [events, date],
  );
  const onCount = SCREENS.filter((s) => latest[s]?.is_on).length;

  function openAdd(screen: number, isOn: boolean) {
    // 기록 id 를 미리 정해 둔다. 저장을 다시 시도해도 같은 기록 하나만 남는다.
    setForm({ kind: "add", screen, isOn, id: crypto.randomUUID() });
    setTime(isToday ? nowTime() : "12:00");
    setError(null);
  }

  function openEdit(event: AirconEvent) {
    setForm({ kind: "edit", event });
    setTime(toTimeString(event.happened_at));
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form || busy) return;
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setError("시각을 입력해 주세요.");
      return;
    }
    // 고칠 때는 그 기록의 원래 날짜를 유지하고 시각만 바꾼다.
    const day = form.kind === "edit" ? toDateString(new Date(form.event.happened_at)) : date;
    const happenedAt = kstDateTime(day, time);
    if (new Date(happenedAt).getTime() > Date.now() + 60_000) {
      setError("아직 오지 않은 시각입니다. 실제로 켜거나 끈 시각을 넣어 주세요.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const saved =
        form.kind === "add"
          ? await addAirconEvent(supabase, {
              id: form.id,
              screen_no: form.screen,
              is_on: form.isOn,
              happened_at: happenedAt,
            })
          : await updateAirconEvent(supabase, form.event.id, { happened_at: happenedAt });
      setEvents((prev) => [...prev.filter((x) => x.id !== saved.id), saved]);
      setForm(null);
    } catch {
      setError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteAirconEvent(supabase, deleting.id);
      setEvents((prev) => prev.filter((x) => x.id !== deleting.id));
      setDeleting(null);
    } catch {
      setDeleteError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const formTitle =
    form?.kind === "add"
      ? `${form.screen}관 에어컨 ${form.isOn ? "켜기" : "끄기"}`
      : form
        ? `${form.event.screen_no}관 ${form.event.is_on ? "켠" : "끈"} 시각 고치기`
        : "";
  const formDay = form?.kind === "edit" ? toDateString(new Date(form.event.happened_at)) : date;

  return (
    <section aria-labelledby="aircon-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="aircon-title" className="text-title font-bold">
          에어컨
        </h2>
        <p className="text-label text-text-2">
          지금 켜진 관{" "}
          <span className="num font-semibold text-text">
            {onCount === 0
              ? "없음"
              : SCREENS.filter((s) => latest[s]?.is_on)
                  .map((s) => `${s}관`)
                  .join(" · ")}
          </span>
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {SCREENS.map((screen) => {
          const last = latest[screen];
          const on = last?.is_on ?? false;
          return (
            <li
              key={screen}
              className={`flex flex-col gap-1.5 rounded-md border p-2.5 ${
                on ? "border-done-bd bg-done-bg" : "border-border bg-surface"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="font-bold">{screen}관</span>
                <span className={`text-label font-semibold ${on ? "text-done-t" : "text-text-3"}`}>
                  {on ? "켜짐" : "꺼짐"}
                </span>
              </div>
              <p className="num min-h-4 text-meta text-text-2">
                {last ? `${formatChangedAt(last.happened_at, today)}부터` : "기록 없음"}
              </p>
              <button
                type="button"
                onClick={() => openAdd(screen, !on)}
                className={`h-7 rounded-sm border text-label font-semibold ${
                  on
                    ? "border-border-strong bg-surface hover:bg-surface-2"
                    : "border-done-solid bg-done-solid text-white hover:bg-done-t"
                }`}
              >
                {on ? "끄기" : "켜기"}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-1.5">
        <h3 className="flex items-baseline gap-2 font-bold">
          {formatShortDate(date, today)} 켜고 끈 기록
          <span className="num text-label font-semibold text-text-3">{dayEvents.length}건</span>
        </h3>
        {dayEvents.length === 0 ? (
          <p className="rounded-md border border-dashed border-border-strong px-3 py-4 text-center text-text-3">
            이 날짜에 켜거나 끈 기록이 없습니다.
          </p>
        ) : (
          <ul className="overflow-hidden rounded-md border border-border">
            {dayEvents.map((ev) => (
              <li key={ev.id} className="flex items-baseline gap-3 px-3 py-1.5 odd:bg-surface even:bg-surface-2">
                <time dateTime={ev.happened_at} className="num w-12 shrink-0 font-semibold">
                  {toTimeString(ev.happened_at)}
                </time>
                <span className="w-10 shrink-0 font-semibold">{ev.screen_no}관</span>
                <span className={`w-10 shrink-0 font-semibold ${ev.is_on ? "text-done-t" : "text-text-2"}`}>
                  {ev.is_on ? "켬" : "끔"}
                </span>
                <span className="num min-w-0 flex-1 text-meta text-text-3" title="이 기록을 입력한 시각">
                  입력 {formatChangedAt(ev.created_at, date)}
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(ev)}
                  className="shrink-0 rounded-sm border border-border-strong bg-surface px-1.5 py-0.5 text-label font-medium hover:bg-surface-2"
                >
                  시각 고치기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleting(ev);
                  }}
                  className="shrink-0 rounded-sm px-1.5 py-0.5 text-label text-text-3 hover:bg-need-bg hover:text-need-t"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={form !== null}
        onClose={() => !busy && setForm(null)}
        labelledBy="aircon-form-title"
        className="w-[min(22rem,calc(100vw-2rem))]"
      >
        <form onSubmit={submit} className="flex flex-col gap-3">
          <h2 id="aircon-form-title" className="text-title font-bold">
            {formTitle}
          </h2>
          <label className="flex flex-col gap-1">
            <span className="text-label font-semibold text-text-2">
              실제로 {form?.kind === "edit" ? (form.event.is_on ? "켠" : "끈") : form?.isOn ? "켠" : "끈"} 시각 (
              {formatShortDate(formDay, today)})
            </span>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              autoFocus
              required
              className="num h-10 rounded-md border border-border-strong bg-surface px-3 text-title"
            />
          </label>
          <p className="text-label text-text-3">
            지금 시각이 들어가 있습니다. 조금 전에 켜거나 껐다면 그 시각으로 고쳐 주세요. 입력한 시각은 따로 자동 기록됩니다.
          </p>
          {error && (
            <p role="alert" className="text-label text-need-t">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setForm(null)}
              disabled={busy}
              className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2 disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
            >
              {busy ? "저장 중…" : "저장"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="이 기록을 삭제할까요?"
        confirmLabel="삭제"
        busy={deleteBusy}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        {deleting && (
          <>
            <p className="rounded-sm border border-border bg-surface-2 px-2 py-1.5 text-text">
              <span className="num font-semibold">{toTimeString(deleting.happened_at)}</span> · {deleting.screen_no}관{" "}
              {deleting.is_on ? "켬" : "끔"}
            </p>
            <p className="mt-2">삭제하면 되돌릴 수 없고, 그 관의 지금 상태는 남은 기록 중 가장 늦은 것으로 정해집니다.</p>
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}

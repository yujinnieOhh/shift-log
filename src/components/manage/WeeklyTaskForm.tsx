"use client";

import { useId, useState } from "react";
import {
  describeRule,
  NTH_LABEL,
  NTH_ORDER,
  WEEKDAY_LABEL,
  WEEKDAY_ORDER,
  type WeeklyTaskInput,
} from "@/lib/db/weekly";

type Props = {
  /** 고칠 때는 지금 값, 새로 만들 때는 비워 둔다 */
  initial?: WeeklyTaskInput;
  submitLabel: string;
  /** 저장. 실패하면 throw 하면 된다(입력한 내용은 그대로 남고 안내가 뜬다). */
  onSubmit: (input: WeeklyTaskInput) => Promise<void>;
  onCancel?: () => void;
};

const toggleBase = "h-8 min-w-8 rounded-pill border px-2.5 text-label font-semibold transition-colors";
const toggleOn = "border-ink bg-ink text-on-ink";
const toggleOff = "border-border-strong bg-surface text-text-2 hover:bg-surface-2 hover:text-text";

function toggled(list: number[], value: number): number[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * 위클리 할 일 추가·수정 칸.
 * 이름 → 요일(여러 개) → 반복(매주 / 매달 정해진 주)을 고르면, 아래에 "매달 둘째·넷째 수요일" 처럼 결과 문장을 보여 준다.
 */
export function WeeklyTaskForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const id = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? []);
  const [monthly, setMonthly] = useState(initial?.weeks_of_month != null);
  const [weeks, setWeeks] = useState<number[]>(initial?.weeks_of_month ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = title.trim();
  const missing = !trimmed
    ? "할 일 이름을 적어 주세요."
    : weekdays.length === 0
      ? "요일을 하나 이상 골라 주세요."
      : monthly && weeks.length === 0
        ? "몇째 주인지 하나 이상 골라 주세요."
        : null;
  const input: WeeklyTaskInput = { title: trimmed, weekdays, weeks_of_month: monthly ? weeks : null };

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
      await onSubmit(input);
      if (!initial) {
        // 새로 추가했으면 다음 할 일을 바로 적을 수 있게 비운다(요일·반복은 이어서 쓰기 쉽게 그대로 둔다)
        setTitle("");
      }
    } catch {
      setError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-title`} className="text-label font-semibold text-text-2">
          할 일
        </label>
        <input
          id={`${id}-title`}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          placeholder="예: 소화기 점검"
          autoComplete="off"
          maxLength={80}
          className="h-9 rounded-md border border-border-strong bg-surface px-3 placeholder:text-text-3"
        />
      </div>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-label font-semibold text-text-2">요일</legend>
        <div className="flex flex-wrap gap-1">
          {WEEKDAY_ORDER.map((w) => {
            const on = weekdays.includes(w);
            return (
              <button
                key={w}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setWeekdays((prev) => toggled(prev, w));
                  setError(null);
                }}
                className={`${toggleBase} ${on ? toggleOn : toggleOff}`}
              >
                {WEEKDAY_LABEL[w]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-label font-semibold text-text-2">반복</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name={`${id}-repeat`} checked={!monthly} onChange={() => setMonthly(false)} className="accent-ink" />
            매주
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name={`${id}-repeat`} checked={monthly} onChange={() => setMonthly(true)} className="accent-ink" />
            매달 정해진 주만
          </label>
        </div>
        {monthly && (
          <div role="group" aria-label="몇째 주" className="mt-1 flex flex-wrap gap-1">
            {NTH_ORDER.map((n) => {
              const on = weeks.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setWeeks((prev) => toggled(prev, n));
                    setError(null);
                  }}
                  className={`${toggleBase} ${on ? toggleOn : toggleOff}`}
                >
                  {NTH_LABEL[n]}
                </button>
              );
            })}
          </div>
        )}
        {monthly && (
          <p className="text-label text-text-3">
            둘째 수요일 = 그 달에 두 번째로 오는 수요일(8~14일). 마지막 = 그 달의 마지막 그 요일.
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <p aria-live="polite" className="min-w-0 flex-1 text-label text-text-2">
          {weekdays.length > 0 && (!monthly || weeks.length > 0) ? (
            <>
              <strong className="font-semibold text-text">{describeRule(input)}</strong> 일지에 나옵니다
            </>
          ) : (
            "요일을 고르면 언제 나오는지 여기에 보입니다"
          )}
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

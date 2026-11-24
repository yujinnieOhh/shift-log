"use client";

import { useEffect, useState } from "react";
import { useAutosave, type SaveState } from "@/lib/useAutosave";
import { formatTenths, parseTemp } from "@/lib/db/temperature";

type Props = {
  hour: number;
  screen: number;
  /** DB 에 저장된 값 (0.1도 단위 정수). 없으면 null */
  saved: number | null;
  /** 직전 시간대의 값. 비어 있는 칸에 흐리게 보여 주고, ▲▼ 의 출발점이 된다. 없으면 null */
  prefill: number | null;
  /** 값 저장(null = 칸 비우기). 실패하면 throw. */
  onSave: (hour: number, screen: number, tenths: number | null) => Promise<void>;
  /** 저장 상태가 바뀔 때 부모에게 알린다 (저장 실패 안내용) */
  onState: (key: string, state: SaveState) => void;
};

/** 0.0 ~ 99.9 ℃ 범위로 자른다 (DB 칸이 nn.n 까지만 담는다) */
const clamp = (tenths: number) => Math.min(999, Math.max(0, tenths));

/**
 * 온도 한 칸. 한 입력칸에서 세 가지 방법이 모두 된다(모드 전환 없음).
 * - 직접 타이핑: 25.4
 * - ▲▼ 버튼 또는 ↑↓ 키: 0.1도씩. 칸이 비어 있으면 직전 시간대 값에서 출발한다.
 * - 비워 두면 직전 값이 흐리게 보인다(아직 저장된 값은 아님).
 * 값이 바뀌면 잠깐 뒤 자동 저장된다.
 */
export function TempCell({ hour, screen, saved, prefill, onSave, onState }: Props) {
  const [text, setText] = useState(saved === null ? "" : formatTenths(saved));
  const key = `${hour}-${screen}`;

  const { state, change, flush, discard } = useAutosave(async (value) => {
    // 훅이 문자열을 다루므로 "비우기"는 빈 문자열로 주고받는다.
    await onSave(hour, screen, value === "" ? null : Number(value));
  }, 600);

  useEffect(() => {
    onState(key, state);
  }, [key, state, onState]);

  const parsed = text.trim() === "" ? null : parseTemp(text);
  const invalid = text.trim() !== "" && parsed === null;

  function commit(nextText: string) {
    setText(nextText);
    const t = nextText.trim();
    if (t === "") {
      // 저장된 값이 있던 칸을 비우면 기록을 지운다. 원래 빈 칸이면 할 일이 없다.
      if (saved !== null) change("");
      else discard();
      return;
    }
    const tenths = parseTemp(t);
    if (tenths === null) discard(); // 숫자 형식이 아니면 저장하지 않는다
    else change(String(tenths));
  }

  function step(delta: number) {
    const base = parsed ?? prefill;
    if (base === null) return; // 출발점이 없으면(첫 기록) 직접 입력해야 한다
    // 비어 있던 칸은 ▲▼ 첫 클릭에 "직전 값 ± 0.1" 이 된다.
    commit(formatTenths(clamp(base + delta)));
  }

  const canStep = (parsed ?? prefill) !== null;
  const border =
    state === "error" || invalid
      ? "border-need-solid"
      : state === "pending" || state === "saving"
        ? "border-warn-solid"
        : "border-border-strong";

  return (
    <div className="flex items-stretch justify-center">
      <input
        value={text}
        inputMode="decimal"
        aria-label={`${hour}시 ${screen}관 온도`}
        aria-invalid={invalid || undefined}
        title={
          invalid
            ? "숫자로 입력해 주세요 (예: 25.4)"
            : state === "error"
              ? "저장하지 못했습니다. 자동으로 다시 시도합니다."
              : undefined
        }
        placeholder={prefill === null ? "–" : formatTenths(prefill)}
        onChange={(e) => commit(e.target.value)}
        onBlur={() => {
          if (invalid) {
            // 잘못된 글자는 저장된 값으로 되돌린다
            setText(saved === null ? "" : formatTenths(saved));
            discard();
          } else {
            // "25" 나 "24,8" 처럼 친 값은 포커스가 빠질 때 "25.0" / "24.8" 모양으로 맞춘다
            if (parsed !== null) setText(formatTenths(parsed));
            if (state === "pending") void flush();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            step(1);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            step(-1);
          } else if (e.key === "Enter") {
            e.currentTarget.blur();
          }
        }}
        className={`num h-8 w-14 rounded-l-sm border bg-surface px-1 text-center text-body placeholder:text-text-3 ${border}`}
      />
      <div className="flex flex-col">
        <button
          type="button"
          tabIndex={-1}
          disabled={!canStep}
          onClick={() => step(1)}
          aria-label={`${hour}시 ${screen}관 0.1도 올리기`}
          className="flex h-4 w-5 items-center justify-center rounded-tr-sm border border-l-0 border-border-strong bg-surface-2 text-[9px] leading-none text-text-2 hover:bg-border disabled:opacity-30"
        >
          ▲
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={!canStep}
          onClick={() => step(-1)}
          aria-label={`${hour}시 ${screen}관 0.1도 내리기`}
          className="flex h-4 w-5 items-center justify-center rounded-br-sm border border-l-0 border-t-0 border-border-strong bg-surface-2 text-[9px] leading-none text-text-2 hover:bg-border disabled:opacity-30"
        >
          ▼
        </button>
      </div>
    </div>
  );
}

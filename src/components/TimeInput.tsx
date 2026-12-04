"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** "HH:mm" (24시간제). 비어 있으면 "" */
  value: string;
  /** 알아볼 수 있는 시각이 되면 "HH:mm", 아니면 "" 를 넘긴다 */
  onChange: (value: string) => void;
};

/**
 * 적은 글자를 "HH:mm" 으로 읽는다. 못 읽으면 null.
 * "13:05", "1305", "13 05", "905"(→ 09:05), "9:05", "13"(→ 13:00), "9"(→ 09:00) 를 받는다.
 */
export function parseTime(text: string): string | null {
  const t = text.trim();
  let h: number;
  let m: number;
  const sep = t.match(/^(\d{1,2})\s*[:.\s]\s*(\d{1,2})$/);
  if (sep) {
    h = Number(sep[1]);
    m = Number(sep[2]);
    if (sep[2].length === 1) return null; // "13:5" 처럼 분을 다 안 적은 경우
  } else if (/^\d{1,4}$/.test(t)) {
    if (t.length <= 2) {
      h = Number(t);
      m = 0;
    } else {
      h = Number(t.slice(0, -2));
      m = Number(t.slice(-2));
    }
  } else {
    return null;
  }
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * 24시간제 시각 입력 칸.
 *
 * 브라우저 기본 시각 칸(<input type="time">)은 컴퓨터 언어 설정을 따라 "오후 01:05"처럼 오전/오후로 보여 주고,
 * 앱에서 이를 바꿀 방법이 없다. 그래서 글자 칸으로 직접 받는다.
 * - "1305"처럼 숫자만 쳐도 되고, 칸을 벗어나면 "13:05"로 정리된다.
 * - 못 읽는 값이면 빨간 테두리 + 저장할 때 브라우저가 안내 말풍선을 띄운다(00:00~23:59).
 * - 테두리 색은 이 칸이 정한다(맞음/틀림에 따라 바뀌므로). 바깥에서는 border 두께·모서리·높이만 넘긴다.
 */
export function TimeInput({ value, onChange, className = "", onBlur, ...rest }: Props) {
  const [text, setText] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  // 바깥에서 값이 바뀌면(예: "지금 시각"으로 다시 채움) 칸의 글자도 맞춘다.
  if (value !== prevValue) {
    setPrevValue(value);
    if ((parseTime(text) ?? "") !== value) setText(value);
  }

  const invalid = text.trim() !== "" && parseTime(text) === null;

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      placeholder={rest.placeholder ?? "13:05"}
      value={text}
      aria-invalid={invalid || undefined}
      ref={(el) => {
        el?.setCustomValidity(invalid ? "시각을 00:00 ~ 23:59 사이로 적어 주세요. 예: 13:05" : "");
      }}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseTime(e.target.value) ?? "";
        setPrevValue(parsed);
        onChange(parsed);
      }}
      onBlur={(e) => {
        const parsed = parseTime(text);
        if (parsed) setText(parsed);
        onBlur?.(e);
      }}
      className={`num w-[4.5rem] text-center ${invalid ? "border-need-solid" : "border-border-strong"} ${className}`}
    />
  );
}

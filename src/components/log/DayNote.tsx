"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { DAY_NOTE_TEMPLATE, dayNoteTitle, saveDayNote } from "@/lib/db/dayNotes";
import { logEvent } from "@/lib/db/usage";
import { errorMessage } from "@/lib/errors";
import { useAutosave } from "@/lib/useAutosave";
import { SaveIndicator } from "./SaveIndicator";

type Props = {
  /** 일지 날짜 "YYYY-MM-DD" (KST) */
  date: string;
  /** 저장돼 있는 내용. 아직 저장한 적 없는 날짜면 null (기본 문구를 보여 준다). */
  initialContent: string | null;
};

// 접힘/펼침 상태는 이 컴퓨터에만 기억한다(다른 날짜로 가도, 새로고침해도 마지막 상태 유지).
const OPEN_KEY = "shiftlog:daynote-open";
const listeners = new Set<() => void>();
function subscribeOpen(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== "0"; // 기본은 펼침
  } catch {
    return true;
  }
}
function writeOpen(open: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    /* 기억하지 못해도 동작에는 문제없다 */
  }
  listeners.forEach((fn) => fn());
}

/**
 * 날짜별 "기본 정보" 메모. 일지 날짜와 작성 칸 사이에 있고, 눌러서 접었다 펼 수 있다.
 * - 처음에는 [스케줄] [관람객] [정산차] 세 줄이 들어 있고, 자유롭게 고친다.
 * - 저장 버튼이 없다. 내용이 바뀌면 잠깐 뒤 자동 저장된다(일지 항목과 같은 저장 규칙).
 * - 접힌 상태의 이름은 [스케줄] 줄에 적은 내용이다. 비어 있으면 "기본 정보".
 */
export function DayNote({ date, initialContent }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [text, setText] = useState(initialContent ?? DAY_NOTE_TEMPLATE);
  const open = useSyncExternalStore(subscribeOpen, readOpen, () => true);

  const { state, change, flush } = useAutosave(async (value) => {
    try {
      await saveDayNote(supabase, date, value);
    } catch (e) {
      logEvent(supabase, "error", { where: "day_note", message: errorMessage(e).slice(0, 200) });
      throw e;
    }
  });

  // 접혀 있는 동안 저장이 실패하면 눈에 띄지 않으므로, 실패했을 때는 펼쳐서 보여 준다.
  useEffect(() => {
    if (state === "error") writeOpen(true);
  }, [state]);

  const title = dayNoteTitle(text);
  const panelId = `day-note-${date}`;

  return (
    <section className="rounded-md border border-border bg-surface shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => writeOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span aria-hidden="true" className={`shrink-0 text-[10px] text-text-3 transition-transform ${open ? "rotate-90" : ""}`}>
            ▶
          </span>
          <span className={`min-w-0 truncate font-semibold ${title === "기본 정보" ? "text-text-2" : ""}`}>{title}</span>
        </button>
        <SaveIndicator state={state} />
        {state === "error" && (
          <button
            type="button"
            onClick={() => void flush()}
            className="shrink-0 rounded-sm border border-need-bd bg-need-bg px-2 py-0.5 text-label font-semibold text-need-t hover:border-need-solid"
          >
            다시 시도
          </button>
        )}
      </div>

      {open && (
        <div id={panelId} className="border-t border-border px-3 py-2">
          <label htmlFor={`${panelId}-text`} className="sr-only">
            기본 정보 (스케줄 · 관람객 · 정산차 등)
          </label>
          <textarea
            id={`${panelId}-text`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              change(e.target.value);
            }}
            onBlur={() => {
              if (state === "pending") void flush();
            }}
            rows={3}
            spellCheck={false}
            className="min-h-[4.5rem] w-full resize-none field-sizing-content rounded-sm border border-transparent bg-transparent leading-6 hover:border-border focus:border-border-strong"
          />
          {state === "error" && (
            <p role="alert" className="text-label text-need-t">
              저장하지 못했습니다. 적은 내용은 이 화면에 그대로 있고, 자동으로 다시 시도합니다.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

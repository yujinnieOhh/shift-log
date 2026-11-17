"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { createEntry, updateEntry } from "@/lib/db/entries";
import type { Category, LogEntry, Status } from "@/lib/db/types";
import { Composer } from "./Composer";
import { EntryList } from "./EntryList";

type Props = {
  /** 이 화면이 보여주는 날짜 "YYYY-MM-DD" (KST). 새 항목은 이 날짜로 저장된다. */
  date: string;
  initialEntries: LogEntry[];
  categories: Category[];
};

/**
 * 하루치 일지의 화면 상태를 들고 있는 컴포넌트.
 * 처음 목록은 서버가 읽어 준 값(initialEntries)으로 시작하고, 이후 작성·수정은 여기 state 에 바로 반영한다.
 */
export function LogBoard({ date, initialEntries, categories }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState(initialEntries);

  async function addEntry(input: { id: string; category: string; content: string }) {
    const saved = await createEntry(supabase, { ...input, entry_date: date });
    // 재시도로 같은 id 가 두 번 돌아와도 목록에는 한 줄만 남긴다.
    setEntries((prev) => [...prev.filter((e) => e.id !== saved.id), saved]);
  }

  async function saveContent(id: string, content: string) {
    const saved = await updateEntry(supabase, id, { content });
    // 응답에서 "내가 바꾼 칸"만 반영한다. 내용 저장과 상태 저장의 응답이 뒤바뀌어 도착해도 서로를 되돌리지 않는다.
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, content: saved.content, updated_at: saved.updated_at } : e)),
    );
  }

  async function saveStatus(id: string, status: Status | null) {
    // 상태 칸만 보낸다. 바뀐 시각(status_changed_at)은 DB 트리거가 찍어서 돌려준다.
    const saved = await updateEntry(supabase, id, { status });
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id
          ? { ...e, status: saved.status, status_changed_at: saved.status_changed_at, updated_at: saved.updated_at }
          : e,
      ),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Composer date={date} categories={categories} onSubmit={addEntry} />
      <EntryList entries={entries} onSaveContent={saveContent} onSaveStatus={saveStatus} />
    </div>
  );
}

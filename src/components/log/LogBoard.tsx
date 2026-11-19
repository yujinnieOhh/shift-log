"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { createEntry, deleteEntry, listEntriesByDate, updateEntry } from "@/lib/db/entries";
import type { Category, LogEntry, Status } from "@/lib/db/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Composer } from "./Composer";
import { EntryList } from "./EntryList";

type Props = {
  /** 이 화면이 보여주는 날짜 "YYYY-MM-DD" (KST). 새 항목은 이 날짜로 저장된다. */
  date: string;
  initialEntries: LogEntry[];
  categories: Category[];
};

/** 두 목록이 화면에 보이는 내용 기준으로 같은지 (id·내용·상태·카테고리·순서) */
function sameEntries(a: LogEntry[], b: LogEntry[]) {
  if (a.length !== b.length) return false;
  return a.every((x, i) => {
    const y = b[i];
    return x.id === y.id && x.content === y.content && x.status === y.status && x.category === y.category;
  });
}

/**
 * 하루치 일지의 화면 상태를 들고 있는 컴포넌트.
 * 처음 목록은 서버가 읽어 준 값(initialEntries)으로 시작하고, 이후 작성·수정·삭제는 여기 state 에 바로 반영한다.
 */
export function LogBoard({ date, initialEntries, categories }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState(initialEntries);
  // 목록을 서버 값으로 통째로 갈아 끼울 때 올린다 → 각 줄을 새로 만들어 줄 안의 입력값도 새 값으로 맞춘다.
  const [generation, setGeneration] = useState(0);

  const [deleting, setDeleting] = useState<LogEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 지금 화면의 목록을 비동기 콜백에서도 읽을 수 있게 ref 에 맞춰 둔다.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  // 뒤로 가기·앞으로 가기로 돌아온 화면은 브라우저가 "예전에 받아 둔 목록"으로 그린다.
  // 그 사이에 쓴 항목이 빠져 보일 수 있어서, 화면이 뜰 때 최신 목록을 한 번 더 읽어 다르면 바꾼다.
  useEffect(() => {
    let cancelled = false;
    listEntriesByDate(supabase, date)
      .then((fresh) => {
        if (cancelled) return;
        if (sameEntries(entriesRef.current, fresh)) return;
        setEntries(fresh);
        setGeneration((g) => g + 1);
      })
      .catch(() => {
        /* 실패하면 서버가 준 처음 목록을 그대로 쓴다 */
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, date]);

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

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteEntry(supabase, deleting.id);
      setEntries((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
    } catch {
      setDeleteError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Composer date={date} categories={categories} onSubmit={addEntry} />
      <EntryList
        entries={entries}
        generation={generation}
        onSaveContent={saveContent}
        onSaveStatus={saveStatus}
        onRequestDelete={(entry) => {
          setDeleteError(null);
          setDeleting(entry);
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="이 항목을 삭제할까요?"
        confirmLabel="삭제"
        busy={deleteBusy}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        {deleting && (
          <>
            <p className="rounded-sm border border-border bg-surface-2 px-2 py-1.5 text-text">
              <span className="mr-1.5 font-semibold">[{deleting.category}]</span>
              <span className="whitespace-pre-wrap">{deleting.content}</span>
            </p>
            <p className="mt-2">삭제하면 되돌릴 수 없습니다.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

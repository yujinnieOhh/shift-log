"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { deleteFeedback } from "@/lib/db/feedback";
import type { Feedback } from "@/lib/db/types";
import { toDateString, toTimeString, formatShortDate } from "@/lib/date";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/** 주소를 사람이 읽는 화면 이름으로: "/?date=2026-11-25" → "일지 (11/25)" */
function pageLabel(page: string, today: string): string {
  const [path, query = ""] = page.split("?");
  const date = new URLSearchParams(query).get("date");
  const suffix = date ? ` (${formatShortDate(date, today)})` : "";
  if (path === "/") return `일지${suffix}`;
  if (path === "/temperature") return `온도${suffix}`;
  if (path === "/movies") return "영화 목록";
  if (path.startsWith("/movies/")) return "영화 모아보기";
  if (path === "/search") return "검색";
  if (path === "/feedback") return "피드백";
  return path;
}

/** 브라우저 정보에서 기기 종류만 짧게: 매장 PC(Windows·Edge)에서 온 것인지 구분하는 용도 */
function deviceLabel(ua: string | null): string {
  if (!ua) return "";
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "";
  return [os, browser].filter(Boolean).join(" · ");
}

/** 받은 피드백 목록. 최근 것부터, 날짜별로 묶어 보여 준다. 확인을 마친 것은 지울 수 있다. */
export function FeedbackList({ initial, today }: { initial: Feedback[]; today: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [deleting, setDeleting] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 날짜별 묶음 (KST 기준, 최근 날짜부터)
  const days = useMemo(() => {
    const map = new Map<string, Feedback[]>();
    for (const f of items) {
      const day = toDateString(new Date(f.created_at));
      map.set(day, [...(map.get(day) ?? []), f]);
    }
    return [...map.entries()];
  }, [items]);

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    try {
      await deleteFeedback(supabase, deleting.id);
      setItems((prev) => prev.filter((f) => f.id !== deleting.id));
      setDeleting(null);
    } catch {
      setError("삭제하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
        아직 받은 피드백이 없습니다. 화면 오른쪽 아래 ‘피드백’ 버튼으로 남길 수 있습니다.
      </p>
    );
  }

  return (
    <>
      {days.map(([day, list]) => (
        <section key={day} aria-label={`${day} 피드백`} className="flex flex-col gap-1.5">
          <h2 className="flex items-baseline gap-2 font-bold">
            {formatShortDate(day, today)}
            <span className="num text-label font-semibold text-text-3">{list.length}건</span>
          </h2>
          <ul className="overflow-hidden rounded-md border border-border">
            {list.map((f) => (
              <li key={f.id} className="flex items-baseline gap-3 px-3 py-2 odd:bg-surface even:bg-surface-2">
                <time dateTime={f.created_at} className="num shrink-0 text-meta text-text-3">
                  {toTimeString(f.created_at)}
                </time>
                <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
                  {pageLabel(f.page, today)}
                </span>
                <p className="min-w-0 flex-1 whitespace-pre-wrap">{f.content}</p>
                <span className="shrink-0 text-meta text-text-3">{deviceLabel(f.user_agent)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setDeleting(f);
                  }}
                  className="shrink-0 rounded-sm px-1.5 py-0.5 text-label text-text-3 hover:bg-need-bg hover:text-need-t"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <ConfirmDialog
        open={deleting !== null}
        title="이 피드백을 삭제할까요?"
        confirmLabel="삭제"
        busy={busy}
        error={error}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        {deleting && (
          <>
            <p className="rounded-sm border border-border bg-surface-2 px-2 py-1.5 whitespace-pre-wrap text-text">
              {deleting.content}
            </p>
            <p className="mt-2">삭제하면 되돌릴 수 없습니다.</p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}

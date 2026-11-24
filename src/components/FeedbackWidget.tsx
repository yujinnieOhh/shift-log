"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { addFeedback } from "@/lib/db/feedback";

/**
 * 모든 화면 오른쪽 아래에 떠 있는 피드백 버튼.
 * 누르면 작은 입력 창이 열리고, 쓰던 화면을 그대로 보면서 한두 줄 남길 수 있다(화면을 가리는 큰 창이 아니다).
 * 보내면 내용 · 보낸 화면의 주소 · 시각이 저장된다. 누가 보냈는지는 저장하지 않는다.
 */
export function FeedbackWidget() {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 보내기가 끝나기 전까지 같은 id 를 유지한다. 실패 후 다시 눌러도 같은 피드백 하나만 남는다.
  const pendingId = useRef<string | null>(null);

  useEffect(() => {
    if (open) textRef.current?.focus();
  }, [open]);

  // Esc 로 닫는다. 쓰던 글은 지우지 않으므로 다시 열면 그대로 있다.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content || busy) return;
    pendingId.current ??= crypto.randomUUID();
    setBusy(true);
    setError(null);
    try {
      await addFeedback(supabase, {
        id: pendingId.current,
        content,
        // 어느 화면에서 보냈는지: 주소의 경로와 ?date= 같은 뒷부분까지
        page: window.location.pathname + window.location.search,
        user_agent: navigator.userAgent,
      });
      pendingId.current = null;
      setText("");
      setSent(true);
    } catch {
      setError("보내지 못했습니다. 쓴 내용은 그대로 있습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-30 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <form
          onSubmit={send}
          aria-label="피드백 보내기"
          className="flex w-80 flex-col gap-2 rounded-md border border-border-strong bg-surface p-3 shadow-md"
        >
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">피드백 남기기</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="피드백 창 닫기"
              className="-mr-1 inline-flex h-6 w-6 items-center justify-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
            >
              ×
            </button>
          </div>

          {sent ? (
            <>
              <p role="status" className="rounded-sm bg-plan-bg px-2 py-2 text-plan-t">
                전달됐습니다. 고맙습니다.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="h-8 self-end rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2"
              >
                하나 더 남기기
              </button>
            </>
          ) : (
            <>
              <label htmlFor="feedback-text" className="text-label text-text-2">
                불편했던 점, 헷갈린 점, 있으면 좋겠는 것을 편하게 적어 주세요. 짧아도 좋습니다.
              </label>
              <textarea
                ref={textRef}
                id="feedback-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="예) 날짜 바꾸는 버튼이 어디 있는지 한참 찾았어요"
                className="resize-none rounded-md border border-border-strong bg-surface px-2 py-1.5 placeholder:text-text-3"
              />
              {error && (
                <p role="alert" className="text-label text-need-t">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-meta text-text-3">지금 보고 있는 화면과 시각이 함께 저장됩니다</span>
                <button
                  type="submit"
                  disabled={busy || text.trim() === ""}
                  className="h-8 shrink-0 rounded-md bg-ink px-3 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-40"
                >
                  {busy ? "보내는 중…" : "보내기"}
                </button>
              </div>
            </>
          )}

          <Link href="/feedback" className="self-start text-meta text-text-3 underline hover:text-text">
            지금까지 남긴 피드백 보기
          </Link>
        </form>
      )}

      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setSent(false);
        }}
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-1.5 rounded-pill bg-ink px-4 font-semibold text-on-ink shadow-md hover:bg-ink-hover"
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M2.5 3.5h11v7.5h-6l-3 2.5v-2.5h-2z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
        피드백
      </button>
    </div>
  );
}

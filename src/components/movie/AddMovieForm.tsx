"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { cleanMovieName, createMovie, movieKey } from "@/lib/db/movies";
import type { Movie } from "@/lib/db/types";

/**
 * 영화 목록에 새 영화 추가. 추가하면 서버 목록을 다시 읽어 화면을 갱신한다.
 * 띄어쓰기·대소문자만 다른 이름이 이미 있으면 새로 만들지 않고 알려 준다.
 */
export function AddMovieForm({ movies }: { movies: Movie[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = cleanMovieName(name);
    if (!cleaned || busy) return;

    const same = movies.find((m) => movieKey(m.name) === movieKey(cleaned));
    if (same) {
      setMessage({
        kind: "info",
        text: `이미 ${same.is_active ? "상영 중" : "종영"} 목록에 있는 영화입니다: ${same.name}`,
      });
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      await createMovie(supabase, cleaned);
      setName("");
      router.refresh();
    } catch {
      setMessage({ kind: "error", text: "영화를 추가하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 shadow-sm">
      <div className="flex gap-2">
        <label htmlFor="new-movie" className="sr-only">
          새 영화 이름
        </label>
        <input
          id="new-movie"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setMessage(null);
          }}
          placeholder="새 영화 이름"
          autoComplete="off"
          maxLength={60}
          className="h-9 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 placeholder:text-text-3"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-9 shrink-0 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
        >
          {busy ? "추가 중…" : "영화 추가"}
        </button>
      </div>
      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={`text-label ${message.kind === "error" ? "text-need-t" : "text-text-2"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

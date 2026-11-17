"use client";

import { useRef, useState } from "react";
import type { Category } from "@/lib/db/types";

type Props = {
  categories: Category[];
  /** 저장을 실제로 수행한다. 실패하면 throw. 성공해야 입력창이 비워진다. */
  onSubmit: (input: { id: string; category: string; content: string }) => Promise<void>;
};

const CUSTOM = "__custom__";

/**
 * 새 항목 작성. 카테고리 버튼을 누르면 선택 + 입력창 포커스, 내용 입력 후 Enter(또는 추가)로 저장.
 * 선택한 카테고리는 저장 후에도 유지돼 같은 분류를 연달아 쓸 수 있다.
 */
export function Composer({ categories, onSubmit }: Props) {
  const [selected, setSelected] = useState<string | null>(null); // 카테고리 이름 또는 CUSTOM
  const [custom, setCustom] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const contentRef = useRef<HTMLInputElement>(null);
  const customRef = useRef<HTMLInputElement>(null);
  // 저장이 끝나기 전까지 같은 id 를 유지한다. 실패 후 다시 눌러도 같은 행으로 저장돼 중복이 생기지 않는다.
  const pendingId = useRef<string | null>(null);

  const category = selected === CUSTOM ? custom.trim() : selected;

  function pick(name: string) {
    setSelected(name);
    setMessage(null);
    if (name === CUSTOM) {
      // 직접 입력 칸이 그려진 다음에 포커스
      requestAnimationFrame(() => customRef.current?.focus());
    } else {
      contentRef.current?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const text = content.trim();
    if (!category) {
      setMessage("카테고리를 먼저 선택해 주세요.");
      return;
    }
    if (!text) {
      contentRef.current?.focus();
      return;
    }

    pendingId.current ??= crypto.randomUUID();
    setSaving(true);
    setMessage(null);
    try {
      await onSubmit({ id: pendingId.current, category, content: text });
      pendingId.current = null;
      setContent("");
    } catch {
      // 입력한 내용은 그대로 둔다. 다시 Enter 를 누르면 같은 id 로 재시도된다.
      setMessage("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setSaving(false);
      contentRef.current?.focus();
    }
  }

  const chip =
    "h-8 rounded-md border px-3 text-body font-medium transition-colors";
  const chipOff = "border-border-strong bg-surface text-text hover:bg-surface-2";
  const chipOn = "border-ink bg-ink text-on-ink";

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 shadow-sm"
    >
      <div role="group" aria-label="카테고리" className="flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={selected === c.name}
            onClick={() => pick(c.name)}
            className={`${chip} ${selected === c.name ? chipOn : chipOff}`}
          >
            {c.name}
          </button>
        ))}
        {selected === CUSTOM ? (
          <input
            ref={customRef}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter 는 무시. 조합이 끝난 Enter 는 내용 칸으로 이동.
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                contentRef.current?.focus();
              }
            }}
            maxLength={12}
            placeholder="카테고리 이름"
            aria-label="직접 입력 카테고리"
            className="h-8 w-32 rounded-md border border-ink bg-surface px-2 text-body"
          />
        ) : (
          <button
            type="button"
            onClick={() => pick(CUSTOM)}
            className={`${chip} border-dashed border-border-strong bg-transparent text-text-2 hover:bg-surface-2`}
          >
            ＋ 직접 입력
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <input
          ref={contentRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={category ? `${category} — 내용을 입력하고 Enter` : "카테고리를 고르고 내용을 입력하세요"}
          aria-label="내용"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-body placeholder:text-text-3"
        />
        <button
          type="submit"
          disabled={saving}
          className="h-10 shrink-0 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
        >
          {saving ? "저장 중…" : "추가"}
        </button>
      </div>

      {message && (
        <p role="alert" className="text-label text-need-t">
          {message}
        </p>
      )}
    </form>
  );
}

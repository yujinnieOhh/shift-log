"use client";

import { useMemo, useState } from "react";
import { addNews, setNewsHidden, updateNews, type NewsInput } from "@/lib/db/appNews";
import { errorMessage } from "@/lib/errors";
import { NEWS_KINDS, type NewsItem, type NewsKind } from "@/lib/news";
import { createClient } from "@/lib/supabase/client";
import { NewsBody, NewsMeta } from "@/components/news/NewsView";

type Props = { initialNews: NewsItem[]; today: string };

/**
 * 어드민: 앱 소식 쓰기 · 고치기 · 내리기.
 * - 등록 시각은 DB 가 [등록]을 누른 순간 분 단위로 찍는다(고쳐도 그대로, "수정됨"만 붙는다).
 * - 내리기 = 매장 화면에서 숨김. 지우지 않으므로 다시 올릴 수 있다.
 */
export function NewsAdmin({ initialNews, today }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [news, setNews] = useState(initialNews);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const replace = (saved: NewsItem) => setNews((prev) => prev.map((n) => (n.id === saved.id ? saved : n)));

  async function create(input: NewsInput) {
    const saved = await addNews(supabase, input);
    setNews((prev) => [saved, ...prev]);
  }

  async function save(id: string, input: NewsInput) {
    replace(await updateNews(supabase, id, input));
    setEditingId(null);
  }

  async function toggleHidden(item: NewsItem) {
    setBusyId(item.id);
    setListError(null);
    try {
      replace(await setNewsHidden(supabase, item.id, !item.is_hidden));
    } catch (e) {
      setListError(`바꾸지 못했습니다. (${errorMessage(e)})`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="news-new-title" className="rounded-md border border-border bg-surface p-4 shadow-sm">
        <h2 id="news-new-title" className="font-bold">
          새 글 쓰기
        </h2>
        {/* 등록하면 key 가 바뀌어 빈 칸으로 다시 시작한다 */}
        <NewsForm key={news.length} submitLabel="등록" onSubmit={create} />
      </section>

      <section aria-labelledby="news-list-title" className="flex flex-col gap-2">
        <h2 id="news-list-title" className="flex items-baseline gap-2 font-bold">
          등록한 글
          <span className="num text-label font-semibold text-text-3">{news.length}건</span>
        </h2>
        {listError && (
          <p role="alert" className="rounded-sm border border-need-bd bg-need-bg px-3 py-2 text-label text-need-t">
            {listError}
          </p>
        )}
        {news.length === 0 ? (
          <p className="text-text-3">아직 등록한 글이 없습니다.</p>
        ) : (
          <ol className="flex flex-col border-t border-border">
            {news.map((item) => (
              <li key={item.id} className={`border-b border-border py-3 ${item.is_hidden ? "opacity-50" : ""}`}>
                {editingId === item.id ? (
                  <NewsForm
                    initial={item}
                    submitLabel="저장"
                    onSubmit={(input) => save(item.id, input)}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <NewsMeta item={item} today={today} />
                        {item.is_hidden && (
                          <span className="rounded-pill bg-ink px-1.5 text-meta text-on-ink">내림</span>
                        )}
                      </div>
                      <h3 className="mt-1 font-bold break-keep">{item.title}</h3>
                      <NewsBody body={item.body} className="text-text-2" />
                    </div>
                    <div className="flex shrink-0 gap-2 text-label">
                      <button
                        type="button"
                        onClick={() => setEditingId(item.id)}
                        className="h-8 rounded-md border border-border-strong bg-surface px-2.5 font-medium hover:bg-surface-2"
                      >
                        고치기
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => toggleHidden(item)}
                        className="h-8 rounded-md border border-border-strong bg-surface px-2.5 font-medium hover:bg-surface-2 disabled:opacity-50"
                      >
                        {item.is_hidden ? "다시 올리기" : "내리기"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/** 글 쓰기·고치기 칸. 오른쪽(좁으면 아래)에 매장 화면에서 보일 모양을 미리 보여 준다. */
function NewsForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: NewsItem;
  submitLabel: string;
  onSubmit: (input: NewsInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [kind, setKind] = useState<NewsKind>(initial?.kind ?? "업데이트");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!title.trim()) {
      setError("제목을 써 주세요.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ kind, title: title.trim(), body: body.trim() });
    } catch (err) {
      setError(`저장하지 못했습니다. 쓴 내용은 그대로 있습니다. (${errorMessage(err)})`);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="mb-1 text-label font-semibold">종류</legend>
          {NEWS_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`h-8 rounded-md border px-2.5 text-label font-medium ${
                kind === k ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface hover:bg-surface-2"
              }`}
            >
              {k}
            </button>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-label font-semibold">
          제목
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 rounded-md border border-border-strong bg-surface px-2 text-body font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold">
          내용
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={6}
            className="rounded-md border border-border-strong bg-surface px-2 py-1.5 text-body font-normal"
          />
          <span className="font-normal text-text-3">줄마다 한 문단. “- ”로 시작하는 줄은 글머리 목록이 됩니다.</span>
        </label>
        {error && (
          <p role="alert" className="text-label text-need-t">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="h-9 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
          >
            {busy ? "저장 중…" : submitLabel}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-md border border-border-strong bg-surface px-4 font-medium hover:bg-surface-2"
            >
              취소
            </button>
          )}
        </div>
      </div>

      <div aria-label="미리보기" className="rounded-md border border-dashed border-border-strong p-3">
        <p className="text-meta font-semibold text-text-3">매장 화면에서 보이는 모양</p>
        <span className="mt-2 inline-block rounded-pill border border-border-strong px-1.5 text-meta text-text-3">
          {kind}
        </span>
        <h3 className="mt-1 font-bold break-keep">{title.trim() || "제목"}</h3>
        <NewsBody body={body} className="text-text-2" />
      </div>
    </form>
  );
}

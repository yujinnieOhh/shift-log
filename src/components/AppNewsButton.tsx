"use client";

import { useEffect, useMemo, useState } from "react";
import { isNewNews, OPEN_APP_NEWS_EVENT, sortedNews, type NewsItem } from "@/content/appNews";
import { formatShortDate } from "@/lib/date";
import { createClient } from "@/lib/supabase/client";
import { logEvent } from "@/lib/db/usage";
import { Modal } from "./Modal";

/**
 * 상단 바 오른쪽, 로그아웃 왼쪽의 [앱 소식] 버튼. 개발자가 매니저들에게 알리는 글(content/appNews.ts)을 창으로 보여 준다.
 *
 * 매장 공지·앞으로의 일정을 모아 보는 "공지·일정" 패널(예정)과 헷갈리지 않게:
 * - 로그아웃과 같은 작은 글씨로, "앱·계정" 자리(오른쪽 끝)에 둔다. 매일 쓰는 매장 기능이 아니라 앱에 대한 소식이라서.
 * - 새 소식(올린 날부터 7일)이 있으면 글자가 주황색, 없으면 회색. 공유 계정이라 "읽음"을 사람마다 기억할 수 없어서 기간으로 정한다.
 * - 창 안: 새 소식은 위에 크게, 7일이 지난 글은 아래 "지난 소식"에 작은 회색 글씨로 남긴다(지우지 않는다).
 * - 일지의 [알림] 줄에서도 이 창을 연다(OPEN_APP_NEWS_EVENT).
 */
export function AppNewsButton({ today }: { today: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const news = useMemo(() => sortedNews(), []);
  const fresh = news.filter((n) => isNewNews(n, today));
  const past = news.filter((n) => !isNewNews(n, today));

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      logEvent(supabase, "news_open", { new_count: fresh.length, from: "log_alert" });
    };
    window.addEventListener(OPEN_APP_NEWS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_APP_NEWS_EVENT, onOpen);
  }, [supabase, fresh.length]);

  function openNews() {
    setOpen(true);
    // 매니저들이 실제로 열어 보는지 (내용·작성자는 남기지 않는다)
    logEvent(supabase, "news_open", { new_count: fresh.length, from: "top_bar" });
  }

  return (
    <>
      <button
        type="button"
        onClick={openNews}
        aria-haspopup="dialog"
        className={`text-label ${fresh.length > 0 ? "font-semibold text-warn-t hover:underline" : "text-text-3 hover:text-text"}`}
      >
        앱 소식
        {fresh.length > 0 && <span className="sr-only"> (새 소식 {fresh.length}건)</span>}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        labelledBy="app-news-title"
        className="w-[min(34rem,calc(100vw-2rem))]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="app-news-title" className="text-title font-bold">
            앱 소식
          </h2>
          <button type="button" onClick={() => setOpen(false)} className="text-label text-text-2 hover:text-text">
            닫기
          </button>
        </div>
        <p className="mt-1 text-label break-keep text-text-2">
          교대일지를 만드는 사람이 알려 드리는 글이에요. 새 기능, 보내 주신 피드백에 대한 답을 여기에 올려요.
        </p>

        <div className="mt-4 flex max-h-[65vh] flex-col overflow-y-auto border-t border-border">
          {fresh.length === 0 && <p className="py-3 text-label text-text-3">최근 7일 동안 새 소식이 없어요.</p>}
          <ol>
            {fresh.map((item, i) => (
              <li key={`${item.date}-${i}`} className="border-b border-border py-3">
                <NewsMeta item={item} today={today} />
                <h3 className="mt-1 font-bold break-keep">{item.title}</h3>
                <NewsBody body={item.body} className="text-text-2" />
              </li>
            ))}
          </ol>

          {past.length > 0 && (
            <section aria-labelledby="app-news-past" className="pt-4">
              <h3 id="app-news-past" className="text-label font-semibold text-text-3">
                지난 소식
              </h3>
              <ol className="text-label text-text-3">
                {past.map((item, i) => (
                  <li key={`${item.date}-${i}`} className="border-b border-border py-2 last:border-b-0">
                    <NewsMeta item={item} today={today} />
                    <h4 className="mt-0.5 font-semibold break-keep">{item.title}</h4>
                    <NewsBody body={item.body} />
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </Modal>
    </>
  );
}

/** 날짜(·시각) · 종류 · 새 소식 꼬리표 */
function NewsMeta({ item, today }: { item: NewsItem; today: string }) {
  const fresh = isNewNews(item, today);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label">
      <span className="num text-text-3">
        {formatShortDate(item.date, today)}
        {item.time && ` ${item.time}`}
      </span>
      <span className="rounded-pill border border-border-strong px-1.5 text-meta text-text-3">{item.kind}</span>
      {fresh && (
        <span className="rounded-pill border border-warn-bd bg-warn-bg px-1.5 text-meta font-semibold text-warn-t">
          새 소식
        </span>
      )}
    </div>
  );
}

/** 문단 목록을 그린다. 이어지는 "- " 문단들은 하나의 글머리 목록으로 묶는다. */
function NewsBody({ body, className = "" }: { body: string[]; className?: string }) {
  const blocks: (string | string[])[] = [];
  for (const line of body) {
    if (line.startsWith("- ")) {
      const last = blocks[blocks.length - 1];
      if (Array.isArray(last)) last.push(line.slice(2));
      else blocks.push([line.slice(2)]);
    } else {
      blocks.push(line);
    }
  }
  return (
    <div className={`mt-1 flex flex-col gap-1 break-keep ${className}`}>
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i} className="list-disc pl-5">
            {b.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b}</p>
        ),
      )}
    </div>
  );
}

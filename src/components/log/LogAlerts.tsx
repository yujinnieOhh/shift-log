"use client";

import { formatShortDate } from "@/lib/date";
import { newsAlertsOn, newsDay, newsTime, OPEN_APP_NEWS_EVENT, type NewsItem } from "@/lib/news";

/**
 * 일지 맨 위의 [알림] 묶음. 사용자가 쓰거나 고칠 수 없는, 앱이 저절로 만드는 줄이다(중요처럼 맨 위에 모이지만 조작 불가).
 * - 지금: 앱 소식에 새 글이 올라온 날(lib/news.ts 의 LOG_ALERT_DAYS 기간) "앱 소식에 새 글이 있습니다" 줄.
 * - 나중: 공지·일정 패널에 바뀐 내용이 생긴 날도 여기에 줄을 더한다.
 * 띄울 알림이 없으면 묶음 자체가 안 보인다. 일지 항목으로 저장하지 않고 앱 소식 글에서 그때그때 만든다(그래서 매니저가 지우거나 고칠 수 없다).
 */
export function LogAlerts({ news: allNews, date, today }: { news: NewsItem[]; date: string; today: string }) {
  const news = newsAlertsOn(allNews, date);
  if (news.length === 0) return null;

  return (
    <section aria-labelledby="alerts-title" className="flex flex-col gap-1.5">
      <h2 id="alerts-title" className="flex items-baseline gap-2 font-bold">
        알림
        <span className="num text-label font-semibold text-text-3">{news.length}건</span>
        <span className="text-label font-normal text-text-3">앱이 자동으로 알려 드리는 내용입니다</span>
      </h2>
      <ul className="rounded-sm border-l-4 border-ink bg-surface">
        {news.map((n) => (
          <li
            key={n.id}
            className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-border px-3 py-2 last:border-b-0"
          >
            <span className="break-keep">
              <b>앱 소식</b>에 새 글이 있습니다
            </span>
            <span className="num text-label text-text-3">
              {formatShortDate(newsDay(n), today)} {newsTime(n)} · {n.title}
            </span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(OPEN_APP_NEWS_EVENT))}
              className="ml-auto text-label font-medium text-text-2 hover:text-text hover:underline"
            >
              열어 보기
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

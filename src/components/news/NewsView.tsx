import { formatShortDate } from "@/lib/date";
import { isNewNews, newsDay, newsTime, type NewsItem } from "@/lib/news";

/** 날짜·시각 · 종류 · 새 소식 꼬리표 (+ 고친 적 있으면 "수정됨") */
export function NewsMeta({ item, today }: { item: NewsItem; today: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label">
      <span className="num text-text-3">
        {formatShortDate(newsDay(item), today)} {newsTime(item)}
      </span>
      <span className="rounded-pill border border-border-strong px-1.5 text-meta text-text-3">{item.kind}</span>
      {isNewNews(item, today) && (
        <span className="rounded-pill border border-warn-bd bg-warn-bg px-1.5 text-meta font-semibold text-warn-t">
          새 소식
        </span>
      )}
      {item.edited_at && <span className="text-meta text-text-3">수정됨</span>}
    </div>
  );
}

/** 본문을 그린다. 줄마다 한 문단, 이어지는 "- " 줄들은 하나의 글머리 목록으로 묶는다. 빈 줄은 건너뛴다. */
export function NewsBody({ body, className = "" }: { body: string; className?: string }) {
  const blocks: (string | string[])[] = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("- ")) {
      const last = blocks[blocks.length - 1];
      if (Array.isArray(last)) last.push(line.slice(2));
      else blocks.push([line.slice(2)]);
    } else {
      blocks.push(line);
    }
  }
  if (blocks.length === 0) return null;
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

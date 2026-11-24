import Link from "next/link";
import type { LogEntry } from "@/lib/db/types";
import { entryHref, formatShortDate, relativeDayLabel } from "@/lib/date";
import { StatusWord } from "@/components/log/StatusText";

/** 내용에서 검색어와 일치하는 부분을 <mark> 로 감싼다 (대소문자 무시). */
function Highlighted({ text, query }: { text: string; query: string }) {
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(needle); needle && at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className="rounded-sm bg-warn-bg px-0.5 text-text">
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/**
 * 검색 결과 목록. 한 줄 전체가 링크라서 어디를 눌러도 그 날짜 일지의 해당 줄로 이동한다.
 * 수정은 일지 화면에서 하므로 여기서는 읽기 전용.
 */
export function SearchResults({ entries, query, today }: { entries: LogEntry[]; query: string; today: string }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
      {entries.map((e) => (
        <li key={e.id} className="bg-surface">
          <Link
            href={entryHref(e, today)}
            className="flex items-baseline gap-3 px-3 py-2 hover:bg-plan-bg focus-visible:bg-plan-bg"
          >
            <span className="flex w-36 shrink-0 items-baseline gap-1.5">
              <span className="num text-label font-semibold text-plan-t">{formatShortDate(e.entry_date, today)}</span>
              <span className="text-meta text-text-3">{relativeDayLabel(e.entry_date, today)}</span>
            </span>
            <span className="shrink-0 rounded-sm border border-border-strong px-1.5 text-label font-semibold text-text-2">
              {e.category}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap">
              <span className={e.status === "done" ? "text-text-3 line-through" : ""}>
                <Highlighted text={e.content} query={query} />
              </span>
              {e.status && (
                <>
                  {" "}
                  <StatusWord status={e.status} />
                </>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

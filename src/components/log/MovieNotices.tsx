import Link from "next/link";
import { addDays, formatShortDate } from "@/lib/date";
import { kdmLeft, type MovieNotice } from "@/lib/db/movies";
import { FilmIcon } from "@/components/movie/MoviePicker";

const chip = "inline-flex shrink-0 items-center rounded-pill border px-2 py-0.5 text-label font-semibold whitespace-nowrap";

/**
 * 일지 '다가오는 일정' 맨 위의 영화 알림(오늘 일지에서만).
 * - 차주종영: "영화명 [차주종영] 12/8 (화)까지 상영 · 12/9 (수)부터 종영"
 * - KDM: "영화명 [KDM D-3] 12/7 (월) 만료" / 당일 "오늘 만료" / 지난 뒤 "만료됨 — 재발급받았다면 만료일을 고치세요"
 * 영화를 누르면 그 영화 화면으로 가서 상태·KDM 을 바로 고칠 수 있다.
 */
export function MovieNotices({ notices, today }: { notices: MovieNotice[]; today: string }) {
  if (notices.length === 0) return null;
  return (
    <ul aria-label="영화 알림" className="divide-y divide-border rounded-sm border border-border bg-surface">
      {notices.map(({ movie, kind, date }) => {
        const d = (s: string) => formatShortDate(s, today);
        let badge: React.ReactNode;
        let text: string;
        if (kind === "ending") {
          badge = <span className={`${chip} border-warn-bd bg-warn-bg text-warn-t`}>차주종영</span>;
          text = date === today ? `오늘 마지막 상영 · ${d(addDays(date, 1))}부터 종영` : `${d(date)}까지 상영 · ${d(addDays(date, 1))}부터 종영`;
        } else {
          const left = kdmLeft(date, today)!;
          badge = (
            <span
              className={`${chip} ${
                left.days <= 0 ? "border-need-solid bg-need-solid text-white" : "border-need-bd bg-need-bg text-need-t"
              }`}
            >
              KDM <span className="num ml-1">{left.text}</span>
            </span>
          );
          text =
            left.days < 0
              ? `${d(date)}에 만료됨 · 재발급받았다면 만료일을 고치세요`
              : left.days === 0
                ? "오늘 만료"
                : `${d(date)} 만료`;
        }
        return (
          <li key={`${kind}-${movie.id}`}>
            <Link
              href={`/movies/${movie.id}`}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 hover:bg-surface-2 focus-visible:bg-surface-2"
            >
              <span className="text-text-3">
                <FilmIcon />
              </span>
              <span className="font-semibold break-keep">{movie.name}</span>
              {badge}
              <span className="num text-label text-text-2">{text}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

"use client";

import { useMemo, useSyncExternalStore } from "react";
import { createEntry, listEntriesByDate, listUpcoming } from "@/lib/db/entries";
import {
  isImportantOn,
  isShownOn,
  isUpcomingOn,
  type Category,
  type LogEntry,
  type Movie,
  type Status,
} from "@/lib/db/types";
import { addDays, dayOf, diffDays } from "@/lib/date";
import { logEvent } from "@/lib/db/usage";
import { movieNotices } from "@/lib/db/movies";
import { Composer } from "./Composer";
import { EntryList } from "./EntryList";
import { LogAlerts } from "./LogAlerts";
import type { NewsItem } from "@/lib/news";
import { MovieNotices } from "./MovieNotices";
import { useEntryBoard } from "./useEntryBoard";

type Props = {
  /** 이 화면이 보여주는 날짜 "YYYY-MM-DD" (KST). */
  date: string;
  /** 오늘 날짜 (KST). 서버가 정해서 내려 준다. */
  today: string;
  initialEntries: LogEntry[];
  /** 이 날짜 일지에 보여 줄 다가오는 일정 (이 날 등록한 예정 일정 + 바로 다음 날 일정) */
  initialUpcoming: LogEntry[];
  categories: Category[];
  /** 영화 목록(상영 중 + 종영). 영화 태그 선택에 쓴다. */
  initialMovies: Movie[];
  /** 앱 소식(내리지 않은 글). 일지 맨 위 [알림]을 만드는 데 쓴다. */
  news: NewsItem[];
};

const byCreated = (a: LogEntry, b: LogEntry) =>
  a.created_at.localeCompare(b.created_at);
const byDateThenCreated = (a: LogEntry, b: LogEntry) =>
  a.entry_date.localeCompare(b.entry_date) || byCreated(a, b);

/** 주소 끝의 #e-<항목 id> 를 읽는다. 검색 결과에서 넘어왔을 때 어느 줄을 찾아왔는지 알기 위해서다. */
function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHashId = () =>
  window.location.hash.startsWith("#e-") ? window.location.hash.slice(3) : null;

/**
 * 일지 화면.
 *
 * 항목은 한 목록(all)에 담고, 화면의 묶음들은 그 목록을 조건으로 걸러 보여 준다.
 * - 알림: 앱이 저절로 만드는 줄(앱 소식에 새 글 등). 쓰거나 고칠 수 없고, 없으면 안 보인다 → LogAlerts
 * - 중요: 그 날짜에 중요로 떠 있는 항목 (다른 날 쓴 것도 포함)
 * - 카테고리별 묶음: 그 날짜에 쓴 나머지 항목을 운영·매점… 끼리 모은 것
 * - 다가오는 일정: 이 날짜보다 뒤의 항목 중, 이 날 등록했거나 일정이 바로 다음 날인 것
 *   (예정 일정은 등록한 날 · 일정 전날 · 일정 당일, 세 날의 일지에만 나온다)
 *   오늘 일지에서는 그 위에 영화 알림(차주종영 · 만료 7일 전부터의 KDM)도 띄운다. 지금 상태를 알리는 것이라 지난 날짜 일지에는 없다.
 * 같은 항목이 복제돼 있지 않으므로 어느 묶음에서 고치든 한 번만 저장된다.
 *
 * 수정·상태·삭제 같은 줄 단위 처리는 useEntryBoard(영화 화면과 공용)가 맡는다.
 */
export function LogBoard({
  date,
  today,
  initialEntries,
  initialUpcoming,
  categories,
  initialMovies,
  news,
}: Props) {
  const highlightId = useSyncExternalStore(
    subscribeHash,
    readHashId,
    () => null
  );

  const {
    supabase,
    all,
    setAll,
    generation,
    handlers,
    movieNames,
    requestMovie,
    dialogs,
    notice,
    tracked,
  } = useEntryBoard({
    initialEntries: [
      ...new Map(
        [...initialEntries, ...initialUpcoming].map((e) => [e.id, e])
      ).values(),
    ],
    initialMovies,
    today,
    categories: categories.map((c) => c.name),
    reload: async (client) => {
      const [day, later] = await Promise.all([
        listEntriesByDate(client, date),
        listUpcoming(client, date),
      ]);
      // 중요 항목이 미래 날짜에 달려 있으면 두 목록에 다 들어올 수 있어 id 로 한 번만 남긴다
      return [...new Map([...day, ...later].map((e) => [e.id, e])).values()];
    },
  });

  // 이 날짜 일지에 보이는 항목 → 중요 묶음과 카테고리 묶음으로 나눈다
  const { important, groups } = useMemo(() => {
    const shown = all.filter((e) => isShownOn(e, date)).sort(byCreated);
    const important = shown.filter((e) => isImportantOn(e, date));
    const rest = shown.filter((e) => !isImportantOn(e, date));

    // 묶음 순서: 카테고리 버튼 순서(운영·매점·영사…) → 그 밖의 직접 입력 카테고리는 이름순
    const order = new Map(categories.map((c, i) => [c.name, i]));
    const names = [...new Set(rest.map((e) => e.category))].sort((a, b) => {
      const ia = order.get(a);
      const ib = order.get(b);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.localeCompare(b, "ko");
    });
    return {
      important,
      groups: names.map((name) => ({
        name,
        entries: rest.filter((e) => e.category === name),
      })),
    };
  }, [all, date, categories]);

  const upcoming = useMemo(() => {
    const nextDate = addDays(date, 1);
    return all
      .filter((e) =>
        isUpcomingOn(e, dayOf(new Date(e.created_at)), date, nextDate)
      )
      .sort(byDateThenCreated);
  }, [all, date]);
  // 영화 알림은 오늘 일지에서만(지금의 상영 상태·KDM 을 알리는 것이므로)
  const notices = useMemo(() => (date === today ? movieNotices(initialMovies, today) : []), [date, today, initialMovies]);
  // 오늘 일지에서는 비어 있어도 안내와 함께 보여 주고, 다른 날짜에서는 보여 줄 일정이 있을 때만 그린다.
  const showUpcoming = upcoming.length > 0 || date === today;

  async function addEntry(input: {
    id: string;
    category: string;
    content: string;
    entryDate: string;
    movieIds: string[];
    status: Status | null;
  }) {
    const saved = await tracked("entry_create", () =>
      createEntry(supabase, {
        id: input.id,
        category: input.category,
        content: input.content,
        entry_date: input.entryDate,
        movie_ids: input.movieIds,
        status: input.status,
      })
    );
    // 재시도로 같은 id 가 두 번 돌아와도 목록에는 한 줄만 남긴다.
    setAll((prev) => [...prev.filter((e) => e.id !== saved.id), saved]);

    // 사용 로그: 글 내용·카테고리 이름·영화 이름은 남기지 않고 숫자와 예/아니오만 남긴다.
    const daysAhead = diffDays(today, input.entryDate);
    logEvent(supabase, "entry_create", {
      length: input.content.length,
      custom_category: !categories.some((c) => c.name === input.category),
      has_status: input.status !== null,
      movie_count: input.movieIds.length,
      days_ahead: daysAhead,
    });
    if (daysAhead > 0)
      logEvent(supabase, "schedule_create", { days_ahead: daysAhead });
    if (input.movieIds.length > 0)
      logEvent(supabase, "movie_tag", {
        count: input.movieIds.length,
        at: "create",
      });
  }

  const empty = important.length === 0 && groups.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <Composer
        date={date}
        today={today}
        categories={categories}
        onSubmit={addEntry}
        movieNames={movieNames}
        onRequestMovie={requestMovie}
      />

      {notice}

      <LogAlerts news={news} date={date} today={today} />

      {empty && (
        <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
          아직 작성된 항목이 없습니다.
        </p>
      )}

      {important.length > 0 && (
        <section
          aria-labelledby="important-title"
          className="flex flex-col gap-1.5"
        >
          <h2
            id="important-title"
            className="flex items-baseline gap-2 font-bold text-warn-t"
          >
            <span aria-hidden="true">★</span> 중요
            <span className="num text-label font-semibold text-text-3">
              {important.length}건
            </span>
            <span className="text-label font-normal text-text-3">
              별표를 끌 때까지 매일 일지에 나옵니다
            </span>
          </h2>
          <div className="rounded-sm border-l-4 border-warn-solid">
            <EntryList
              entries={important}
              generation={generation}
              viewDate={date}
              today={today}
              highlightId={highlightId}
              {...handlers}
            />
          </div>
        </section>
      )}

      {groups.map((group) => (
        <section
          key={group.name}
          aria-label={`${group.name} 항목`}
          className="flex flex-col gap-1.5"
        >
          <h2 className="flex items-baseline gap-2 font-bold">
            {group.name}
            <span className="num text-label font-semibold text-text-3">
              {group.entries.length}건
            </span>
          </h2>
          <EntryList
            entries={group.entries}
            generation={generation}
            showCategory={false}
            viewDate={date}
            today={today}
            highlightId={highlightId}
            {...handlers}
          />
        </section>
      ))}

      {showUpcoming && (
        <section
          aria-labelledby="upcoming-title"
          className="mt-2 flex flex-col gap-2 border-l-4 border-plan-solid pl-3"
        >
          <h2
            id="upcoming-title"
            className="flex items-baseline gap-2 text-title font-bold"
          >
            다가오는 일정
            <span className="num text-label font-semibold text-text-3">
              {upcoming.length + notices.length}건
            </span>
            <span className="text-label font-normal text-text-3">
              이 날 등록한 일정 · 다음 날 일정{notices.length > 0 && " · 영화(차주종영·KDM)"}
            </span>
          </h2>
          <MovieNotices notices={notices} today={today} />
          {/* 영화 알림만 있고 일정이 없으면 "일정이 없습니다" 안내는 띄우지 않는다 */}
          {(upcoming.length > 0 || notices.length === 0) && (
            <EntryList
              entries={upcoming}
              generation={generation}
              showDate
              today={today}
              emptyText="여기에 보일 일정이 없습니다. 위 작성 칸에서 날짜를 바꿔 등록한 일정은 등록한 날, 일정 전날, 일정 당일의 일지에 나옵니다."
              {...handlers}
            />
          )}
        </section>
      )}

      {dialogs}
    </div>
  );
}

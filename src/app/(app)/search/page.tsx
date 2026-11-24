import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { SEARCH_LIMIT, searchEntries } from "@/lib/db/entries";
import { today } from "@/lib/date";
import type { LogEntry } from "@/lib/db/types";
import { SearchResults } from "@/components/search/SearchResults";
import { SearchBox } from "@/components/SearchBox";
import { LogOnMount } from "@/components/UsageLoggers";
import { errorMessage } from "@/lib/errors";

/**
 * 검색 결과 페이지. 주소의 ?q=검색어 로 전체 날짜의 항목을 찾는다.
 * 검색어가 주소에 있어서 새로고침·뒤로 가기를 해도 같은 결과가 다시 나온다.
 */
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim();
  const todayStr = today();

  let results: LogEntry[] = [];
  let loadError: string | null = null;
  if (query) {
    try {
      const supabase = await createClient();
      results = await searchEntries(supabase, query);
    } catch (e) {
      loadError = errorMessage(e);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      {/* 검색어 자체는 남기지 않고, 길이와 결과 건수만 남긴다 */}
      {query && !loadError && (
        <LogOnMount event="search" meta={JSON.stringify({ query_length: query.length, results: results.length })} />
      )}
      {/* 검색창이 상단 바에서 일지 화면으로 옮겨져서, 결과 화면에서도 바로 다시 찾을 수 있게 여기 둔다 */}
      <Suspense fallback={null}>
        <SearchBox />
      </Suspense>

      <h1 className="text-title font-bold">
        {query ? (
          <>
            ‘{query}’ 검색 결과{" "}
            {!loadError && <span className="num text-label font-semibold text-text-3">{results.length}건</span>}
          </>
        ) : (
          "검색"
        )}
      </h1>

      {!query && <p className="text-text-2">검색창에 찾을 말을 입력하고 Enter 를 누르세요. 모든 날짜의 일지에서 찾습니다.</p>}

      {loadError && (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요. ({loadError})
        </p>
      )}

      {query && !loadError && results.length === 0 && (
        <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
          ‘{query}’ 가 들어간 기록이 없습니다. 더 짧은 말로 찾아보세요.
        </p>
      )}

      {results.length > 0 && (
        <>
          <p className="text-label text-text-3">최근 날짜부터 보여 줍니다. 줄을 누르면 그 날짜 일지로 이동합니다.</p>
          <SearchResults entries={results} query={query} today={todayStr} />
          {results.length === SEARCH_LIMIT && (
            <p className="text-label text-text-3">
              결과가 많아 최근 {SEARCH_LIMIT}건까지만 보여 줍니다. 더 구체적인 말로 찾아보세요.
            </p>
          )}
        </>
      )}
    </main>
  );
}

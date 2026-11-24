"use client";

import { usePathname, useSearchParams } from "next/navigation";

/**
 * 검색창 (일지 화면 맨 윗줄 오른쪽, 검색 결과 화면 위). Enter 를 누르면 /search?q=검색어 로 이동한다(일반 GET 폼이라 자바스크립트 없이도 동작).
 * 검색 결과 화면에 있을 때는 지금 검색어를 채워서 보여 준다.
 */
export function SearchBox() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = pathname === "/search" ? (params.get("q") ?? "") : "";

  return (
    <form action="/search" role="search" className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm">
      <label htmlFor="search-q" className="sr-only">
        전체 날짜 검색
      </label>
      <input
        // 검색어가 바뀌면 입력칸을 새로 만들어 새 값으로 채운다
        key={current}
        id="search-q"
        name="q"
        type="search"
        defaultValue={current}
        placeholder="전체 날짜에서 검색"
        autoComplete="off"
        className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-body placeholder:text-text-3"
      />
      <button
        type="submit"
        className="h-8 shrink-0 rounded-md border border-border-strong bg-surface px-3 font-medium hover:bg-surface-2"
      >
        검색
      </button>
    </form>
  );
}

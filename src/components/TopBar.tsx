import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { NavLinks } from "./NavLinks";
import { SearchBox } from "./SearchBox";

/** 모든 화면 위에 있는 상단 바: 앱 이름 · 메뉴(일지/영화) · 검색 · 로그아웃. */
export function TopBar() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-6 py-2.5">
        <Link href="/" className="shrink-0 font-point text-[1.0625rem] hover:underline">
          교대일지
        </Link>

        <NavLinks />

        {/* 검색창은 주소의 검색어를 읽으므로 Suspense 로 감싼다(Next.js 요구 사항) */}
        <Suspense fallback={<div className="flex-1" />}>
          <SearchBox />
        </Suspense>

        <form action={logout} className="ml-auto shrink-0">
          <button type="submit" className="text-label text-text-3 hover:text-text">
            로그아웃
          </button>
        </form>
      </div>
    </header>
  );
}

import Link from "next/link";
import { logout } from "@/app/login/actions";
import { NavLinks } from "./NavLinks";

/** 모든 화면 위에 있는 상단 바: 앱 이름 · 메뉴(일지/영화/온도) · 로그아웃. 검색창은 일지 화면 맨 윗줄에 있다. */
export function TopBar() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-6 py-2.5">
        <Link href="/" className="shrink-0 text-body font-bold hover:underline">
          교대일지
        </Link>

        <NavLinks />

        <form action={logout} className="ml-auto shrink-0">
          <button type="submit" className="text-label text-text-3 hover:text-text">
            로그아웃
          </button>
        </form>
      </div>
    </header>
  );
}

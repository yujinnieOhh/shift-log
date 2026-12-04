"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  // 검색은 일지 화면에서 시작하므로 검색 결과 화면에서도 "일지"를 현재 메뉴로 표시한다
  { href: "/", label: "일지", isCurrent: (path: string) => path === "/" || path === "/search" },
  { href: "/movies", label: "영화", isCurrent: (path: string) => path.startsWith("/movies") },
  { href: "/temperature", label: "온도", isCurrent: (path: string) => path.startsWith("/temperature") },
  { href: "/manage", label: "관리", isCurrent: (path: string) => path.startsWith("/manage") },
];

/** 상단 메뉴: 일지 / 영화 / 온도 / 관리. 지금 있는 화면은 진하게 + 밑줄로 표시한다. */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="주 메뉴" className="flex shrink-0 items-center gap-1">
      {LINKS.map((link) => {
        const current = link.isCurrent(pathname);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-md px-2.5 py-1 ${
              current ? "bg-ink font-semibold text-on-ink" : "font-medium text-text-2 hover:bg-surface-2 hover:text-text"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

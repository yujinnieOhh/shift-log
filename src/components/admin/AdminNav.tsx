"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "앱 소식" },
  { href: "/admin/feedback", label: "피드백" },
];

/** 어드민 상단 메뉴. 지금 보고 있는 메뉴는 밑줄. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="어드민 메뉴" className="flex gap-3 text-label">
      {LINKS.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={active ? "font-semibold underline underline-offset-4" : "opacity-80 hover:opacity-100"}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

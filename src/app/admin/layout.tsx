import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/login/actions";
import { getMyRole } from "@/lib/db/members";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin/AdminNav";

/**
 * 어드민 화면의 틀. 유진(어드민 계정)만 쓰는 곳: 앱 소식 쓰기, 받은 피드백 보기.
 * 매장 계정으로 이 주소에 들어오면 일지로 돌려보낸다. 데이터 자체는 DB 규칙(is_admin)이 한 번 더 막는다.
 * 매장 화면(피드백 버튼·Clarity·사용 로그)과 섞이지 않게 (app) 묶음 밖에 따로 둔다.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  if ((await getMyRole(supabase)) !== "admin") redirect("/");

  return (
    <>
      <header className="border-b border-border bg-ink text-on-ink">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-6 py-2.5">
          <Link href="/admin" className="shrink-0 text-body font-bold hover:underline">
            교대일지 어드민
          </Link>
          <AdminNav />
          <div className="ml-auto flex shrink-0 items-center gap-4 text-label">
            <Link href="/" className="opacity-80 hover:underline hover:opacity-100">
              매장 화면 보기
            </Link>
            <form action={logout}>
              <button type="submit" className="opacity-60 hover:opacity-100">
                로그아웃
              </button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}

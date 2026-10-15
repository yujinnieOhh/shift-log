import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * 모든 요청에서 실행된다. 역할 두 가지:
 * 1. 만료가 가까운 세션 토큰을 갱신해 쿠키에 다시 써준다 (매장 PC 최초 1회 로그인 후 계속 유지되는 이유).
 * 2. 로그인 안 된 요청은 /login 으로, 로그인된 상태의 /login 은 / 로 보낸다.
 * 실제 데이터 접근 차단은 DB 의 RLS 가 담당한다. 여기서는 화면 이동만 한다.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  // .env.local 이 아직 없으면 로그인 검사 없이 통과시켜 안내 화면(page.tsx)을 보여준다.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() 는 토큰을 서버에 검증한다. getSession() 은 쿠키를 믿기만 하므로 여기선 쓰지 않는다.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isLoginPage = pathname.startsWith("/login");

  if (!user && !isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (user && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

"use server";

import { redirect } from "next/navigation";
import { getMyRole } from "@/lib/db/members";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string };

/** 로그인. 성공하면 세션 쿠키가 설정되고, 어드민 계정은 /admin, 매장 계정은 / (일지)로 이동한다. */
export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "이메일과 비밀번호를 입력해 주세요." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // 실제 원인은 서버 터미널에만 남긴다 (화면에는 일반 문구).
    console.error("[login] supabase error:", error.status, error.code, error.message);
    return { error: "로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주세요." };
  }

  redirect((await getMyRole(supabase)) === "admin" ? "/admin" : "/");
}

/** 로그아웃. 매장 PC 에서는 거의 쓰지 않지만 계정 교체·테스트용으로 둔다. */
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

/**
 * 로그인 화면 — 연결 확인용 최소 폼.
 * 스타일·문구·레이아웃은 디자인시스템에 맞춰 직접 다듬을 것. (서버 액션 login 은 그대로 재사용)
 */
export default function LoginPage() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    login,
    {},
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-xl font-bold">교대일지 로그인</h1>
      <form action={formAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          이메일
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            className="rounded-md border border-border bg-surface px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          비밀번호
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="rounded-md border border-border bg-surface px-3 py-2"
          />
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-need-t">
            {state.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-ink px-3 py-2 text-on-ink hover:bg-ink-hover disabled:opacity-50"
        >
          {pending ? "로그인 중…" : "로그인"}
        </button>
      </form>
    </main>
  );
}

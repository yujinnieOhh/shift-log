"use client";

import { useEffect, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { logEvent, type UsageEvent } from "@/lib/db/usage";

/**
 * 화면이 뜰 때 사용 로그를 한 번 남긴다 (검색 결과 화면처럼 "그 화면을 봤다"가 곧 사용인 경우).
 * meta 는 문자열로 받아서, 값이 같으면 다시 남기지 않는다.
 */
export function LogOnMount({ event, meta }: { event: UsageEvent; meta: string }) {
  const supabase = useMemo(() => createClient(), []);
  useEffect(() => {
    logEvent(supabase, event, JSON.parse(meta));
  }, [supabase, event, meta]);
  return null;
}

/**
 * 화면에서 처리되지 못한 오류(자바스크립트 오류, 잡히지 않은 실패)를 사용 로그에 남긴다.
 * 오류 문구는 200자까지만 저장한다.
 */
export function ErrorLogger() {
  const supabase = useMemo(() => createClient(), []);
  useEffect(() => {
    const onError = (e: ErrorEvent) =>
      logEvent(supabase, "error", { where: "window", message: String(e.message).slice(0, 200) });
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason as { message?: unknown } | undefined;
      const message = typeof reason?.message === "string" ? reason.message : String(e.reason);
      logEvent(supabase, "error", { where: "promise", message: message.slice(0, 200) });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [supabase]);
  return null;
}

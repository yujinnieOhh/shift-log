"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 저장 상태.
 * idle    — 바뀐 것 없음
 * pending — 바뀌었고 아직 안 보냄 (입력이 멈추길 기다리는 중)
 * saving  — 서버로 보내는 중
 * saved   — 방금 저장됨
 * error   — 저장 실패 (값은 그대로 들고 있고 자동·수동 재시도)
 */
export type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

/** 실패 후 자동 재시도 간격(ms). 다 쓰면 자동 재시도는 멈추고 "다시 시도" 버튼만 남는다. */
const RETRY_DELAYS = [2000, 5000, 10000, 30000];

/**
 * 입력이 멈추면 저장하는 자동 저장 훅.
 *
 * 지키는 규칙 세 가지:
 * 1. 한 번에 한 요청만 보낸다. 저장 중에 또 바뀌면 줄을 세웠다가, 앞 요청이 끝난 뒤 "가장 최신 값"만 보낸다.
 *    → 느리게 도착한 예전 요청이 최신 값을 덮어쓰는 일이 없다.
 * 2. 실패해도 값을 버리지 않는다. 간격을 늘려 가며 다시 시도하고, 인터넷이 돌아오면 바로 시도한다.
 * 3. 화면을 떠날 때(날짜 이동 등) 아직 안 보낸 값이 있으면 그 자리에서 보낸다.
 */
export function useAutosave(save: (value: string) => Promise<void>, delay = 800) {
  const [state, setState] = useState<SaveState>("idle");

  const latest = useRef<string | null>(null); // 아직 저장되지 않은 최신 값 (없으면 null)
  const inFlight = useRef(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const run = useCallback(async function run(): Promise<void> {
    if (inFlight.current) return; // 진행 중인 요청이 끝나면 아래에서 다시 확인한다
    if (latest.current === null) return;

    const value = latest.current;
    inFlight.current = true;
    if (retry.current) clearTimeout(retry.current);
    setState("saving");

    let failed = false;
    try {
      await saveRef.current(value);
      attempts.current = 0;
      if (latest.current === value) {
        latest.current = null;
        setState("saved");
      }
    } catch {
      failed = true;
      setState("error");
      const wait = RETRY_DELAYS[attempts.current];
      attempts.current += 1;
      if (wait !== undefined) retry.current = setTimeout(run, wait);
    } finally {
      inFlight.current = false;
    }

    // 저장하는 동안 값이 또 바뀌었으면 최신 값으로 한 번 더.
    if (!failed && latest.current !== null) return run();
  }, []);

  /** 값이 바뀔 때마다 호출. 입력이 delay 만큼 멈추면 저장한다. */
  const change = useCallback(
    (value: string) => {
      latest.current = value;
      setState("pending");
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(run, delay);
    },
    [run, delay],
  );

  /** 기다리지 않고 지금 저장 (포커스가 빠질 때, 다시 시도 버튼). */
  const flush = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    attempts.current = 0;
    return run();
  }, [run]);

  /** 아직 안 보낸 변경을 버린다 (되돌리기). */
  const discard = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    if (retry.current) clearTimeout(retry.current);
    latest.current = null;
    setState("idle");
  }, []);

  // 인터넷이 돌아오면 실패한 저장을 바로 다시 시도
  useEffect(() => {
    const onOnline = () => {
      if (latest.current !== null) flush();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  // 저장 안 된 값이 있는 채로 탭을 닫거나 새로고침하면 브라우저가 한 번 물어본다
  useEffect(() => {
    if (state !== "pending" && state !== "saving" && state !== "error") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  // "저장됨" 은 잠깐만 보여 주고 지운다 (줄마다 계속 떠 있으면 소음)
  useEffect(() => {
    if (state !== "saved") return;
    const t = setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 2500);
    return () => clearTimeout(t);
  }, [state]);

  // 화면에서 사라질 때(날짜 이동 등): 대기 중인 값이 있으면 기다리지 말고 지금 한 번 보낸다.
  // 이미 사라진 화면이라 상태 표시·재시도 타이머는 돌리지 않는다.
  useEffect(() => {
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      if (retry.current) clearTimeout(retry.current);
      const value = latest.current;
      if (value !== null && !inFlight.current) {
        latest.current = null;
        void saveRef.current(value).catch(() => {});
      }
    };
  }, []);

  return { state, change, flush, discard };
}

"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * 접었다 펴는 칸의 열림 상태를 이 컴퓨터(localStorage)에 기억한다.
 * 다른 날짜로 가도, 새로고침해도 마지막 상태가 유지된다. 기본은 펼침.
 * 같은 key 를 쓰는 칸이 여러 개면 함께 바뀐다.
 */
const listeners = new Map<string, Set<() => void>>();

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) !== "0";
  } catch {
    return true;
  }
}

function write(key: string, open: boolean) {
  try {
    localStorage.setItem(key, open ? "1" : "0");
  } catch {
    /* 기억하지 못해도 동작에는 문제없다 */
  }
  listeners.get(key)?.forEach((fn) => fn());
}

export function useStoredOpen(key: string): [boolean, (open: boolean) => void] {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(onChange);
      listeners.set(key, set);
      return () => {
        set.delete(onChange);
      };
    },
    [key],
  );
  const open = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => true,
  );
  const setOpen = useCallback((next: boolean) => write(key, next), [key]);
  return [open, setOpen];
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * 화면이 뜰 때 서버 데이터를 한 번 다시 읽는다.
 * 뒤로 가기로 돌아온 화면은 브라우저가 예전에 받아 둔 내용으로 그리는데,
 * 영화 목록의 "미해결 개수"처럼 다른 화면에서 바뀌는 숫자가 낡아 보이지 않게 하기 위해서다.
 */
export function RefreshOnShow() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
  }, [router]);
  return null;
}

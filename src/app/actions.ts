"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createEntry } from "@/lib/db/entries";
import { today } from "@/lib/date";

/** 연결 확인용: 오늘 날짜(KST)로 '운영' 카테고리 항목 하나를 저장한다. 목요일에 실제 저장 흐름으로 교체. */
export async function addTestEntry(formData: FormData) {
  const content = String(formData.get("content") ?? "").trim();
  if (!content) return;
  const supabase = await createClient();
  await createEntry(supabase, {
    entry_date: today(),
    category: "운영",
    content,
    status: "need",
  });
  revalidatePath("/");
}

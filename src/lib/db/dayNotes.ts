import type { SupabaseClient } from "@supabase/supabase-js";

export type DayNote = {
  note_date: string; // "YYYY-MM-DD" (KST)
  content: string;
  created_at: string;
  updated_at: string;
};

/** 새 날짜에 처음 보여 주는 기본 문구. 이 상태 그대로면 DB 에 저장하지 않는다. */
export const DAY_NOTE_TEMPLATE = "[스케줄] \n[관람객] \n[정산차] ";

/**
 * 접힌 토글에 보여 줄 이름.
 * [스케줄] 줄에 적은 내용이 있으면 그 내용을, 없으면 "기본 정보"를 쓴다.
 * 예) "[스케줄] D 강보윤 M1 김예림" → "D 강보윤 M1 김예림"
 */
export function dayNoteTitle(content: string): string {
  for (const line of content.split("\n")) {
    const match = line.trim().match(/^\[스케줄\]\s*(.*)$/);
    if (match && match[1].trim()) return match[1].trim();
  }
  return "기본 정보";
}

/** 그 날짜의 기본 정보. 아직 저장한 적 없으면 null. */
export async function getDayNote(supabase: SupabaseClient, date: string): Promise<DayNote | null> {
  const { data, error } = await supabase.from("day_notes").select("*").eq("note_date", date).maybeSingle();
  if (error) throw error;
  return data as DayNote | null;
}

/** 그 날짜의 기본 정보 저장. 날짜당 한 행이라, 있으면 덮어쓰고 없으면 만든다. */
export async function saveDayNote(supabase: SupabaseClient, date: string, content: string): Promise<DayNote> {
  const { data, error } = await supabase
    .from("day_notes")
    .upsert({ note_date: date, content }, { onConflict: "note_date" })
    .select()
    .single();
  if (error) throw error;
  return data as DayNote;
}

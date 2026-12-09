import type { SupabaseClient } from "@supabase/supabase-js";
import { kstDayRange } from "@/lib/date";

/** 상영관 번호 1~7 — 온도를 기록하는 곳 */
export const SCREENS = [1, 2, 3, 4, 5, 6, 7] as const;

/**
 * 냉난방을 켜고 끄는 곳 = 상영관 1~7 + 로비(8) + 복도(9). 로비·복도는 온도를 기록하지 않고 가동 여부만 남긴다.
 * DB 에는 번호(aircon_events.screen_no)로 저장한다(SQL 011 에서 1~9 허용).
 */
export const HVAC_UNITS = [...SCREENS, 8, 9] as const;
const UNIT_NAMES: Record<number, string> = { 8: "로비", 9: "복도" };

/** 냉난방 위치 이름: "3관", "로비", "복도" */
export const unitLabel = (no: number) => UNIT_NAMES[no] ?? `${no}관`;

/** 이 위치가 온도를 기록하는 곳(상영관)인지 */
export const hasTemperature = (no: number) => no >= 1 && no <= SCREENS.length;

/** 위치 이름 + 목적격 조사: "3관을", "로비를" */
export const unitObject = (no: number) => {
  const label = unitLabel(no);
  const last = label.charCodeAt(label.length - 1) - 0xac00;
  return label + (last >= 0 && last % 28 !== 0 ? "을" : "를");
};

/** 여러 위치를 짧게: "1 · 3관 · 로비" (상영관은 번호만 잇고 끝에 "관") */
export function unitList(nos: number[]): string {
  if (nos.length === 0) return "없음";
  const screens = nos.filter(hasTemperature);
  const others = nos.filter((n) => !hasTemperature(n)).map(unitLabel);
  return [...(screens.length ? [`${screens.join(" · ")}관`] : []), ...others].join(" · ");
}
/** 화면에 보여 주는 기록 시간대 07~23시 (매시). 날짜별로 일부 시간대를 "기록 안 함"으로 뺄 수 있다. */
export const HOURS = Array.from({ length: 17 }, (_, i) => i + 7);

export type TemperatureRecord = {
  id: string;
  record_date: string; // "YYYY-MM-DD" (KST)
  hour: number; // 0~23
  screen_no: number; // 1~7
  temp: number; // nn.n
  created_at: string; // 처음 기록한 시각
  updated_at: string; // 마지막으로 고친 시각
};

export type AirconEvent = {
  id: string;
  screen_no: number;
  is_on: boolean;
  happened_at: string; // 실제로 켜거나 끈 시각 (고칠 수 있음)
  created_at: string; // 입력한 시각 (자동)
  updated_at: string;
};

/**
 * 온도는 화면에서 "0.1도 단위의 정수"로 다룬다 (25.4℃ → 254).
 * 0.1 + 0.2 = 0.30000000000000004 같은 소수 계산 오차를 피하기 위해서다.
 */
export const toTenths = (temp: number) => Math.round(temp * 10);
export const fromTenths = (tenths: number) => tenths / 10;
export const formatTenths = (tenths: number) => (tenths / 10).toFixed(1);

/** 입력 글자 → 0.1도 단위 정수. "25", "25.4", "25,4" 를 받는다. 형식이 아니면 null. */
export function parseTemp(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d)?$/.test(t)) return null;
  return Math.round(Number(t) * 10);
}

/** 그 날짜의 온도 기록 전부 */
export async function listTemperatures(supabase: SupabaseClient, date: string): Promise<TemperatureRecord[]> {
  const { data, error } = await supabase
    .from("temperature_records")
    .select("*")
    .eq("record_date", date)
    .order("hour", { ascending: true })
    .order("screen_no", { ascending: true });
  if (error) throw error;
  return data as TemperatureRecord[];
}

/**
 * 그 날짜보다 앞선 기록 중 관별로 가장 마지막 값. 하루의 첫 시간대를 채울 때 "직전 값"으로 쓴다.
 * 최근 기록을 넉넉히(이틀 치) 읽어 와 관마다 처음 만나는 값을 고른다.
 */
/** 어느 관의 가장 마지막 온도 기록: 값(0.1도 단위)과 그 기록의 날짜·시간대 */
export type LatestTemp = { tenths: number; date: string; hour: number };

export async function listBaseline(supabase: SupabaseClient, date: string): Promise<Record<number, LatestTemp>> {
  const { data, error } = await supabase
    .from("temperature_records")
    .select("screen_no, temp, record_date, hour")
    .lt("record_date", date)
    .order("record_date", { ascending: false })
    .order("hour", { ascending: false })
    .limit(HOURS.length * SCREENS.length * 2);
  if (error) throw error;
  const baseline: Record<number, LatestTemp> = {};
  for (const row of data as { screen_no: number; temp: number; record_date: string; hour: number }[]) {
    if (baseline[row.screen_no] === undefined) {
      baseline[row.screen_no] = { tenths: toTenths(row.temp), date: row.record_date, hour: row.hour };
    }
  }
  return baseline;
}

/**
 * 온도 한 칸 저장. 같은 칸(날짜·시각·관)이 이미 있으면 값만 덮어쓴다(upsert).
 * 그래서 저장을 다시 시도해도 행이 두 개 생기지 않는다.
 */
export async function saveTemperature(
  supabase: SupabaseClient,
  cell: { record_date: string; hour: number; screen_no: number; temp: number },
): Promise<TemperatureRecord> {
  const { data, error } = await supabase
    .from("temperature_records")
    .upsert(cell, { onConflict: "record_date,hour,screen_no" })
    .select()
    .single();
  if (error) throw error;
  return data as TemperatureRecord;
}

/** 여러 칸을 한 번에 저장 ("직전 값으로 채우기") */
export async function saveTemperatures(
  supabase: SupabaseClient,
  cells: { record_date: string; hour: number; screen_no: number; temp: number }[],
): Promise<TemperatureRecord[]> {
  const { data, error } = await supabase
    .from("temperature_records")
    .upsert(cells, { onConflict: "record_date,hour,screen_no" })
    .select();
  if (error) throw error;
  return data as TemperatureRecord[];
}

/** 온도 한 칸 지우기 (잘못 넣은 값을 비울 때) */
export async function clearTemperature(
  supabase: SupabaseClient,
  cell: { record_date: string; hour: number; screen_no: number },
): Promise<void> {
  const { error } = await supabase
    .from("temperature_records")
    .delete()
    .eq("record_date", cell.record_date)
    .eq("hour", cell.hour)
    .eq("screen_no", cell.screen_no);
  if (error) throw error;
}

/** 그 영업일(03시~다음 날 03시)에 켜거나 끈 기록, 시각순 */
export async function listAirconEvents(supabase: SupabaseClient, date: string): Promise<AirconEvent[]> {
  const { from, to } = kstDayRange(date);
  const { data, error } = await supabase
    .from("aircon_events")
    .select("*")
    .gte("happened_at", from)
    .lt("happened_at", to)
    .order("happened_at", { ascending: true });
  if (error) throw error;
  return data as AirconEvent[];
}

/**
 * 관별 가장 마지막 기록 = 지금 상태.
 * 최근 기록을 읽어 와 관마다 처음 만나는(가장 늦은) 것을 고른다.
 */
export async function listLatestAircon(supabase: SupabaseClient): Promise<AirconEvent[]> {
  const { data, error } = await supabase
    .from("aircon_events")
    .select("*")
    .order("happened_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const seen = new Set<number>();
  const latest: AirconEvent[] = [];
  for (const ev of data as AirconEvent[]) {
    if (seen.has(ev.screen_no)) continue;
    seen.add(ev.screen_no);
    latest.push(ev);
  }
  return latest;
}

/** 켜거나 끈 기록 추가. happenedAt = 실제 작동 시각 */
export async function addAirconEvent(
  supabase: SupabaseClient,
  event: { id?: string; screen_no: number; is_on: boolean; happened_at: string },
): Promise<AirconEvent> {
  const { data, error } = await supabase
    .from("aircon_events")
    .upsert(event, { onConflict: "id" })
    .select()
    .single();
  if (error) throw error;
  return data as AirconEvent;
}

/** 기록의 작동 시각 고치기 */
export async function updateAirconEvent(
  supabase: SupabaseClient,
  id: string,
  patch: { happened_at: string },
): Promise<AirconEvent> {
  const { data, error } = await supabase.from("aircon_events").update(patch).eq("id", id).select().single();
  if (error) throw error;
  return data as AirconEvent;
}

/** 잘못 넣은 기록 지우기 */
export async function deleteAirconEvent(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("aircon_events").delete().eq("id", id);
  if (error) throw error;
}

/** 그 날짜에 "기록 안 함"으로 표시한 시간대 목록 */
export async function listSkippedHours(supabase: SupabaseClient, date: string): Promise<number[]> {
  const { data, error } = await supabase.from("temperature_skips").select("hour").eq("record_date", date);
  if (error) throw error;
  return (data as { hour: number }[]).map((r) => r.hour);
}

/** 시간대를 "기록 안 함"으로 표시하거나(true) 다시 기록하도록 되돌린다(false). 그 날짜에만 적용된다. */
export async function setHourSkipped(
  supabase: SupabaseClient,
  date: string,
  hour: number,
  skipped: boolean,
): Promise<void> {
  const { error } = skipped
    ? await supabase.from("temperature_skips").upsert({ record_date: date, hour }, { onConflict: "record_date,hour" })
    : await supabase.from("temperature_skips").delete().eq("record_date", date).eq("hour", hour);
  if (error) throw error;
}

/**
 * 그 날짜가 시작되기 직전의 관별 마지막 기록.
 * "그 날 시작(03시)에 이미 켜져 있었는지"를 알아야 전날부터 이어진 가동 구간을 그릴 수 있다.
 */
export async function listAirconBefore(supabase: SupabaseClient, date: string): Promise<AirconEvent[]> {
  const { from } = kstDayRange(date);
  const { data, error } = await supabase
    .from("aircon_events")
    .select("*")
    .lt("happened_at", from)
    .order("happened_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const seen = new Set<number>();
  const last: AirconEvent[] = [];
  for (const ev of data as AirconEvent[]) {
    if (seen.has(ev.screen_no)) continue;
    seen.add(ev.screen_no);
    last.push(ev);
  }
  return last;
}

/** 여러 관의 켜고 끈 기록을 한 번에 저장 (한 요청이라 전부 저장되거나 전부 안 된다) */
export async function addAirconEvents(
  supabase: SupabaseClient,
  events: { id: string; screen_no: number; is_on: boolean; happened_at: string }[],
): Promise<AirconEvent[]> {
  const { data, error } = await supabase.from("aircon_events").upsert(events, { onConflict: "id" }).select();
  if (error) throw error;
  return data as AirconEvent[];
}

/** 기록 여러 건 지우기 (가동 구간 하나 = 켠 기록 + 끈 기록) */
export async function deleteAirconEvents(supabase: SupabaseClient, ids: string[]): Promise<void> {
  const { error } = await supabase.from("aircon_events").delete().in("id", ids);
  if (error) throw error;
}

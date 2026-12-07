import type { AirconEvent } from "@/lib/db/temperature";

/**
 * 냉난방 켜고 끈 기록을 "가동 구간"으로 바꾸는 계산.
 * DB 에는 켠 일·끈 일이 한 건씩 따로 있고(aircon_events), 화면은 그것을 "11:02–11:12" 같은 구간으로 묶어 보여 준다.
 * (테이블 이름은 처음 만든 aircon_ 그대로 두었다. 화면에서 부르는 이름만 "냉난방"이다.)
 */

/** 시각순 정렬. 작동 시각이 같으면 나중에 입력한 기록이 뒤(= 더 최신)로 간다. */
export function byHappened(a: AirconEvent, b: AirconEvent): number {
  return (
    Date.parse(a.happened_at) - Date.parse(b.happened_at) || Date.parse(a.created_at) - Date.parse(b.created_at)
  );
}

/** 기록들 중 가장 마지막 것 = 그 관의 지금 상태 */
export function lastEvent(events: AirconEvent[]): AirconEvent | null {
  return events.length === 0 ? null : [...events].sort(byHappened)[events.length - 1];
}

export type Interval = {
  /** 켠 기록. 그 날 시작(03시) 전에 이미 켜져 있었으면 null */
  start: AirconEvent | null;
  /** 끈 기록. 아직 켜져 있거나 다음 날로 이어지면 null */
  end: AirconEvent | null;
  /** 이 날짜 안에서의 시작·끝 (밀리초). 합계 시간 계산용 */
  fromMs: number;
  toMs: number;
};

/**
 * 한 관의 하루치 가동 구간.
 * @param dayEvents 그 날짜의 기록 (한 관)
 * @param onAtStart 그 날 시작(03시)에 이미 켜져 있었는지
 * @param dayStartMs 그 날 시작(03시)
 * @param untilMs 구간이 열려 있을 때 어디까지로 볼지 (오늘이면 지금, 지난 날이면 그 날 24시)
 */
export function buildIntervals(
  dayEvents: AirconEvent[],
  onAtStart: boolean,
  dayStartMs: number,
  untilMs: number,
): Interval[] {
  const intervals: Interval[] = [];
  let open: { start: AirconEvent | null; fromMs: number } | null = onAtStart ? { start: null, fromMs: dayStartMs } : null;

  for (const ev of [...dayEvents].sort(byHappened)) {
    const at = Date.parse(ev.happened_at);
    if (ev.is_on) {
      // 이미 켜져 있는데 또 "켬"이 오면 무시한다 (구간은 처음 켠 때부터)
      if (!open) open = { start: ev, fromMs: at };
    } else if (open) {
      intervals.push({ start: open.start, end: ev, fromMs: open.fromMs, toMs: at });
      open = null;
    }
    // 꺼져 있는데 "끔"이 오면 무시한다
  }
  if (open) intervals.push({ start: open.start, end: null, fromMs: open.fromMs, toMs: Math.max(untilMs, open.fromMs) });
  return intervals;
}

/** 분 → "41분", "1시간 5분" */
export function formatMinutes(totalMs: number): string {
  const minutes = Math.round(totalMs / 60_000);
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

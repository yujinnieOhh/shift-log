import { createClient } from "@/lib/supabase/server";
import {
  listAirconEvents,
  listBaseline,
  listLatestAircon,
  listSkippedHours,
  listTemperatures,
  type AirconEvent,
  type TemperatureRecord,
} from "@/lib/db/temperature";
import { parseDateParam, today } from "@/lib/date";
import { DateNav } from "@/components/log/DateNav";
import { AirconPanel } from "@/components/temperature/AirconPanel";
import { TemperatureGrid } from "@/components/temperature/TemperatureGrid";
import { errorMessage } from "@/lib/errors";

/**
 * 온도기록 페이지. 주소의 ?date=YYYY-MM-DD 로 날짜를 정하고, 없으면 오늘(KST).
 * 위: 에어컨 켜짐/꺼짐 현황과 기록 · 아래: 상영관 1~7관의 매시(08~23시) 온도 표.
 */
export default async function TemperaturePage({ searchParams }: PageProps<"/temperature">) {
  const params = await searchParams;
  const explicitDate = parseDateParam(params.date);
  const todayStr = today();
  const date = explicitDate ?? todayStr;
  const supabase = await createClient();

  let records: TemperatureRecord[] = [];
  let baseline: Record<number, number> = {};
  let dayEvents: AirconEvent[] = [];
  let latest: AirconEvent[] = [];
  // "기록 안 함" 표는 나중에 추가된 테이블이라, 아직 없으면(null) 그 기능만 끄고 나머지는 그대로 보여 준다.
  let skipped: number[] | null = null;
  let loadError: string | null = null;
  try {
    [records, baseline, dayEvents, latest, skipped] = await Promise.all([
      listTemperatures(supabase, date),
      listBaseline(supabase, date),
      listAirconEvents(supabase, date),
      listLatestAircon(supabase),
      listSkippedHours(supabase, date).catch(() => null),
    ]);
  } catch (e) {
    loadError = errorMessage(e);
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
      <DateNav date={date} followsToday={explicitDate === null} basePath="/temperature" />

      {loadError ? (
        <p role="alert" className="rounded-md border border-need-bd bg-need-bg px-3 py-2 text-need-t">
          온도기록을 불러오지 못했습니다. 새로고침해 주세요. ({loadError})
        </p>
      ) : (
        <>
          {/* key=date: 날짜가 바뀌면 화면 상태를 새로 만든다 */}
          <AirconPanel key={`a-${date}`} date={date} today={todayStr} initialDayEvents={dayEvents} initialLatest={latest} />
          <TemperatureGrid
            key={`t-${date}`}
            date={date}
            isToday={date === todayStr}
            initialRecords={records}
            baseline={baseline}
            initialSkipped={skipped}
          />
        </>
      )}
    </main>
  );
}

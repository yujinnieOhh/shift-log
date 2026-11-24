"use client";

import { useState } from "react";
import type { AirconEvent, LatestTemp, TemperatureRecord } from "@/lib/db/temperature";
import { HvacPanel } from "./HvacPanel";
import { TemperatureGrid } from "./TemperatureGrid";

type Props = {
  date: string;
  today: string;
  records: TemperatureRecord[];
  baseline: Record<number, LatestTemp>;
  skipped: number[] | null;
  dayEvents: AirconEvent[];
  before: AirconEvent[];
};

/**
 * 온도기록 화면의 배치: 냉난방 현황 → 상영관 온도 표 → 냉난방 관별 가동 기록.
 * 온도 표가 아는 "관별 가장 마지막 온도"를 여기서 받아 냉난방 현황에 넘겨 준다
 * (현황에서 관 이름에 마우스를 올리면 현재 온도가 보이게).
 */
export function TemperatureBoard({ date, today, records, baseline, skipped, dayEvents, before }: Props) {
  // 처음에는 이전 날짜의 마지막 값으로 시작하고, 온도 표가 그려지면 곧 최신 값으로 바뀐다.
  const [latestTemps, setLatestTemps] = useState<Record<number, LatestTemp>>(baseline);

  return (
    <HvacPanel date={date} today={today} initialDayEvents={dayEvents} initialBefore={before} latestTemps={latestTemps}>
      <TemperatureGrid
        date={date}
        isToday={date === today}
        initialRecords={records}
        baseline={baseline}
        initialSkipped={skipped}
        onLatestChange={setLatestTemps}
      />
    </HvacPanel>
  );
}

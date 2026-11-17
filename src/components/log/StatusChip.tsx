import { STATUS_LABEL, type Status } from "@/lib/db/types";

/** 상태 칩 (soft 스타일: 배경 + 테두리 + 텍스트). 디자인시스템 "상태 = 완료체크 + 강조 통합". */
const STYLE: Record<Status, string> = {
  need: "bg-need-bg border-need-bd text-need-t",
  plan: "bg-plan-bg border-plan-bd text-plan-t",
  done: "bg-done-bg border-done-bd text-done-t",
};

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex h-5 items-center rounded-pill border px-2 text-label font-semibold ${STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

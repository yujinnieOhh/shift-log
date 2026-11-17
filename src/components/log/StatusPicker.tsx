import { STATUS_LABEL, type Status } from "@/lib/db/types";

const ORDER: Status[] = ["need", "plan", "done"];

/** 선택된 상태 = soft 칩(배경 + 테두리 + 글자색) */
const ON: Record<Status, string> = {
  need: "border-need-bd bg-need-bg text-need-t",
  plan: "border-plan-bd bg-plan-bg text-plan-t",
  done: "border-done-bd bg-done-bg text-done-t",
};

/** 선택 안 된 상태 = 무채색 테두리, 올리면 그 상태 색이 비친다 */
const OFF: Record<Status, string> = {
  need: "border-border-strong text-text-2 hover:border-need-bd hover:text-need-t",
  plan: "border-border-strong text-text-2 hover:border-plan-bd hover:text-plan-t",
  done: "border-border-strong text-text-2 hover:border-done-bd hover:text-done-t",
};

/**
 * 상태 선택: 필요 / 예정 / 완료 세 버튼. 누르면 그 상태가 되고, 켜져 있는 것을 다시 누르면 상태 없음으로 돌아간다.
 * 세 개를 항상 보여 주는 이유: 메뉴를 열 필요 없이 한 번 클릭으로 끝나고, 무엇을 고를 수 있는지 설명 없이 보인다.
 */
export function StatusPicker({
  value,
  onChange,
}: {
  value: Status | null;
  onChange: (next: Status | null) => void;
}) {
  return (
    <div role="group" aria-label="상태" className="flex shrink-0 gap-1">
      {ORDER.map((s) => {
        const on = value === s;
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : s)}
            className={`h-6 rounded-pill border px-2 text-label font-semibold transition-colors ${on ? ON[s] : OFF[s]}`}
          >
            {STATUS_LABEL[s]}
          </button>
        );
      })}
    </div>
  );
}

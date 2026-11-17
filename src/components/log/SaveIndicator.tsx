import type { SaveState } from "@/lib/useAutosave";

const LABEL: Record<SaveState, string> = {
  idle: "",
  pending: "입력 중",
  saving: "저장 중…",
  saved: "저장됨",
  error: "실패",
};

const COLOR: Record<SaveState, string> = {
  idle: "",
  pending: "text-text-3",
  saving: "text-text-3",
  saved: "text-plan-t",
  error: "font-semibold text-need-t",
};

/**
 * 줄 오른쪽의 저장 상태 표시. 자리(너비)를 항상 차지해서, 글자가 나타났다 사라져도 내용 칸 너비가 흔들리지 않는다.
 * aria-live 로 화면 낭독기에도 상태 변화가 전달된다.
 */
export function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <span aria-live="polite" className={`w-12 shrink-0 text-right text-meta ${COLOR[state]}`}>
      {LABEL[state]}
    </span>
  );
}

/** 저장 실패 안내 줄. 실패를 성공처럼 보이게 하지 않고, 내용이 남아 있음을 알려 준다. */
export function SaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <p role="alert" className="mt-1.5 flex flex-wrap items-center gap-2 text-label text-need-t">
      저장하지 못했습니다. 고친 내용은 이 화면에 그대로 있습니다.
      <button
        type="button"
        onClick={onRetry}
        className="rounded-sm border border-need-bd bg-need-bg px-2 py-0.5 font-semibold hover:border-need-solid"
      >
        다시 시도
      </button>
    </p>
  );
}

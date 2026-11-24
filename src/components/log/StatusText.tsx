"use client";

import { useId, type Ref, type TextareaHTMLAttributes } from "react";
import { STATUS_LABEL, type Status } from "@/lib/db/types";

export const STATUSES: Status[] = ["need", "plan", "done"];

/** 상태 글자색 (예전 상태 칩의 글자색 그대로) */
export const STATUS_TONE: Record<Status, string> = {
  need: "text-need-t",
  plan: "text-plan-t",
  done: "text-done-t",
};

/**
 * 내용 끝에 붙는 상태 낱말: "자막 싱크 확인 **필요**"의 **필요**.
 * 상태는 따로 저장된 값(status)이고 내용 글에 섞어 저장하지 않는다. 화면에서만 문장 끝에 이어 붙여 보여 준다.
 * (글에 섞어 저장하면 내용을 고치다 낱말을 지웠을 때 상태와 글이 어긋나고, 상태별로 걸러 보기도 어려워진다.)
 */
export function StatusWord({ status }: { status: Status }) {
  return <strong className={`font-bold ${STATUS_TONE[status]} no-underline`}>{STATUS_LABEL[status]}</strong>;
}

/** 읽기 전용 줄: 내용 + 상태 낱말 */
export function StatusText({ text, status, className = "" }: { text: string; status: Status | null; className?: string }) {
  return (
    <p className={`min-w-0 flex-1 whitespace-pre-wrap ${className}`}>
      <span className={status === "done" ? "text-text-3 line-through" : ""}>{text}</span>
      {status && (
        <>
          {" "}
          <StatusWord status={status} />
        </>
      )}
    </p>
  );
}

type FieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "value"> & {
  value: string;
  status: Status | null;
  /** 칸 모양(여백·테두리·모서리·최소 높이). 보이는 글 층과 입력 층에 똑같이 들어가야 글자 위치가 맞는다. */
  boxClassName: string;
  /** 바깥 감싸개에 붙일 클래스(폭 등) */
  className?: string;
  /** 완료 항목처럼 내용을 흐리게·취소선으로 보여 줄지 */
  dim?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

/**
 * 상태 낱말이 문장 끝에 색·굵기로 붙어 보이는 입력 칸.
 *
 * 입력 칸(textarea) 안의 글자는 일부만 색을 바꿀 수 없어서 두 층을 겹친다.
 *  - 아래층: 내용 + 색 입힌 상태 낱말을 보통 글로 그린다(눈에 보이는 것).
 *  - 위층: 실제 입력 칸. 글자는 투명하게 하고 커서만 보인다.
 * 두 층은 같은 글꼴·여백·줄바꿈 규칙을 써서 글자 위치가 똑같이 겹친다.
 * 상태 낱말은 아래층에만 있으므로 커서가 그 위로 가지 않고, 지우거나 고칠 수 없다(상태는 따로 바꾼다).
 * 높이는 아래층 글 길이에 맞춰 자동으로 늘어난다(같은 격자 칸에 두 층을 겹쳐서).
 */
export function StatusField({ value, status, boxClassName, className = "", dim = false, ref, ...rest }: FieldProps) {
  const statusId = useId();
  const layer = `[grid-area:1/1] whitespace-pre-wrap break-words ${boxClassName}`;
  return (
    <div className={`grid ${className}`}>
      <div aria-hidden="true" className={`${layer} pointer-events-none border-transparent`}>
        <span className={dim ? "text-text-3 line-through" : ""}>{value}</span>
        {status && (
          <>
            {value ? " " : ""}
            <StatusWord status={status} />
          </>
        )}
        {/* 끝이 줄바꿈이면 빈 마지막 줄도 높이에 넣으려고 보이지 않는 글자 하나를 둔다 */}
        {"​"}
      </div>
      <textarea
        ref={ref}
        value={value}
        aria-describedby={status ? statusId : undefined}
        className={`${layer} resize-none overflow-hidden bg-transparent text-transparent caret-text selection:bg-done-bd selection:text-transparent`}
        {...rest}
      />
      {status && (
        <span id={statusId} className="sr-only">
          상태: {STATUS_LABEL[status]}
        </span>
      )}
    </div>
  );
}

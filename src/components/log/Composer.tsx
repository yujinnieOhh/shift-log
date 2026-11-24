"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Category, Status } from "@/lib/db/types";
import { formatShortDate, logHref, parseDateParam, relativeDayLabel } from "@/lib/date";
import { CalendarIcon, DatePickerButton } from "@/components/DatePickerButton";
import { FilmIcon } from "@/components/movie/MoviePicker";
import { StatusPicker } from "./StatusPicker";
import { StatusField } from "./StatusText";

type Props = {
  /** 지금 보고 있는 일지의 날짜. 새 항목의 기본 저장 날짜이고, 쓰다 만 내용도 이 날짜별로 보관한다. */
  date: string;
  /** 오늘 날짜 (KST) */
  today: string;
  categories: Category[];
  /** 저장을 실제로 수행한다. 실패하면 throw. 성공해야 입력창이 비워진다. */
  onSubmit: (input: {
    id: string;
    category: string;
    content: string;
    entryDate: string;
    movieIds: string[];
    status: Status | null;
  }) => Promise<void>;
  /** 영화 id → 이름 */
  movieNames: Record<string, string>;
  /** 영화 선택 창을 열어 달라고 요청한다. 고르고 "적용"하면 onPick 이 불린다(빈 배열 = 태그 없음). */
  onRequestMovie: (currentIds: string[], onPick: (movieIds: string[]) => void) => void;
};

const CUSTOM = "__custom__";

/** 쓰다 만 새 항목. 저장(Enter) 전에 새로고침·탭 닫힘이 있어도 남도록 브라우저에 임시 보관한다. */
type Draft = {
  selected: string | null;
  custom: string;
  content: string;
  target: string | null;
  movieIds: string[];
  status: Status | null;
};
const EMPTY: Draft = { selected: null, custom: "", content: "", target: null, movieIds: [], status: null };
const STATUSES: Status[] = ["need", "plan", "done"];
const draftKey = (date: string) => `shiftlog:draft:${date}`;

function readDraft(date: string): Draft {
  try {
    const raw = localStorage.getItem(draftKey(date));
    if (!raw) return EMPTY;
    const d = JSON.parse(raw) as Partial<Draft>;
    return {
      selected: typeof d.selected === "string" ? d.selected : null,
      custom: typeof d.custom === "string" ? d.custom : "",
      content: typeof d.content === "string" ? d.content : "",
      target: parseDateParam(d.target ?? undefined),
      movieIds: Array.isArray(d.movieIds) ? d.movieIds.filter((id): id is string => typeof id === "string") : [],
      status: STATUSES.includes(d.status as Status) ? (d.status as Status) : null,
    };
  } catch {
    return EMPTY; // 저장소를 못 쓰는 환경(시크릿 창 등)에서도 화면은 정상 동작
  }
}

function writeDraft(date: string, draft: Draft) {
  try {
    if (
      !draft.content &&
      !draft.custom &&
      !draft.selected &&
      !draft.target &&
      draft.movieIds.length === 0 &&
      !draft.status
    ) {
      localStorage.removeItem(draftKey(date));
    }
    else localStorage.setItem(draftKey(date), JSON.stringify(draft));
  } catch {
    /* 임시 보관은 편의 기능이라 실패해도 무시 */
  }
}

const subscribeNothing = () => () => {};

/**
 * 새 항목 작성. 카테고리 버튼을 누르면 선택 + 입력창 포커스, 내용 입력 후 Enter(또는 추가)로 저장.
 * 임시 보관 값은 브라우저에만 있으므로, 서버가 그린 화면과 어긋나지 않게 브라우저에서 한 번 더 그릴 때 읽는다.
 */
export function Composer(props: Props) {
  const onClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  return (
    <ComposerForm
      key={onClient ? "client" : "server"}
      initial={onClient ? readDraft(props.date) : EMPTY}
      persist={onClient}
      {...props}
    />
  );
}

function ComposerForm({
  date,
  today,
  categories,
  onSubmit,
  movieNames,
  onRequestMovie,
  initial,
  persist,
}: Props & { initial: Draft; persist: boolean }) {
  const [selected, setSelected] = useState<string | null>(initial.selected); // 카테고리 이름 또는 CUSTOM
  const [custom, setCustom] = useState(initial.custom);
  const [content, setContent] = useState(initial.content);
  // 저장할 날짜. 기본은 지금 보고 있는 일지 날짜이고, 달력으로 다른 날(주로 미래 = 예정 일정)을 고를 수 있다.
  const [target, setTarget] = useState(initial.target ?? date);
  // 영화 태그(선택 사항, 여러 편 가능). 보관해 둔 id 중 그 사이 지워진 영화는 뺀다.
  const [movieIds, setMovieIds] = useState<string[]>(() => initial.movieIds.filter((id) => movieNames[id]));
  // 상태(선택 사항). 필요한 항목에만 넣는다. 아무것도 안 고르면 상태 없이 저장된다.
  // 고르면 입력 칸 글 끝에 "필요"처럼 색 낱말로 붙어 보인다(저장은 내용과 따로).
  const [status, setStatus] = useState<Status | null>(initial.status);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // 다른 날짜로 저장했을 때의 안내 ("11/25 (수) 일지에 저장했습니다")
  const [savedElsewhere, setSavedElsewhere] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const customRef = useRef<HTMLInputElement>(null);
  // 저장이 끝나기 전까지 같은 id 를 유지한다. 실패 후 다시 눌러도 같은 행으로 저장돼 중복이 생기지 않는다.
  const pendingId = useRef<string | null>(null);

  // 입력이 바뀔 때마다 임시 보관.
  // 서버가 그린 첫 화면(persist=false)은 보관 값을 아직 읽지 않은 빈 상태라, 여기서 쓰면 보관 값을 지워 버린다.
  useEffect(() => {
    if (!persist) return;
    writeDraft(date, { selected, custom, content, target: target === date ? null : target, movieIds, status });
  }, [persist, date, selected, custom, content, target, movieIds, status]);

  const category = selected === CUSTOM ? custom.trim() : selected;

  function pick(name: string) {
    setSelected(name);
    setMessage(null);
    if (name === CUSTOM) {
      // 직접 입력 칸이 그려진 다음에 포커스
      requestAnimationFrame(() => customRef.current?.focus());
    } else {
      contentRef.current?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const text = content.trim();
    if (!category) {
      setMessage("카테고리를 먼저 선택해 주세요.");
      return;
    }
    if (!text) {
      contentRef.current?.focus();
      return;
    }

    pendingId.current ??= crypto.randomUUID();
    setSaving(true);
    setMessage(null);
    try {
      await onSubmit({ id: pendingId.current, category, content: text, entryDate: target, movieIds, status });
      pendingId.current = null;
      setContent("");
      // 다른 날짜로 보낸 항목은 지금 보는 목록에 안 나타날 수 있으니 어디로 갔는지 알려 준다.
      setSavedElsewhere(target === date ? null : target);
      // 다음 항목이 실수로 같은 미래 날짜에 들어가지 않도록 저장 날짜는 원래대로 돌린다.
      setTarget(date);
      // 영화 태그와 상태도 항목마다 따로 고르게 비운다(다음 항목에 실수로 붙지 않게).
      setMovieIds([]);
      setStatus(null);
    } catch {
      // 입력한 내용은 그대로 둔다. 다시 Enter 를 누르면 같은 id 로 재시도된다.
      setMessage("저장하지 못했습니다. 내용은 그대로 있습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setSaving(false);
      contentRef.current?.focus();
    }
  }

  const chip = "h-8 rounded-md border px-3 text-body font-medium transition-colors";
  const chipOff = "border-border-strong bg-surface text-text hover:bg-surface-2";
  const chipOn = "border-ink bg-ink text-on-ink";

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 shadow-sm"
    >
      <div role="group" aria-label="카테고리" className="flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={selected === c.name}
            onClick={() => pick(c.name)}
            className={`${chip} ${selected === c.name ? chipOn : chipOff}`}
          >
            {c.name}
          </button>
        ))}
        {selected === CUSTOM ? (
          <input
            ref={customRef}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter 는 무시. 조합이 끝난 Enter 는 내용 칸으로 이동.
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                contentRef.current?.focus();
              }
            }}
            maxLength={12}
            placeholder="카테고리 이름"
            aria-label="직접 입력 카테고리"
            className="h-8 w-32 rounded-md border border-ink bg-surface px-2 text-body"
          />
        ) : (
          <button
            type="button"
            onClick={() => pick(CUSTOM)}
            className={`${chip} border-dashed border-border-strong bg-transparent text-text-2 hover:bg-surface-2`}
          >
            ＋ 직접 입력
          </button>
        )}
      </div>

      <div className="flex items-end gap-2">
        <StatusField
          ref={contentRef}
          value={content}
          status={status}
          rows={2}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => {
            // Enter = 저장, Shift+Enter = 줄바꿈. 한글 조합 중 Enter 는 무시(두 번 저장 방지).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          placeholder={
            // 상태만 먼저 고른 빈 칸에서는 안내 문구가 상태 낱말과 겹치지 않게 숨긴다
            status && !content
              ? ""
              : category
                ? `${category} — 내용을 입력하고 Enter (줄바꿈은 Shift+Enter)`
                : "카테고리를 고르고 내용을 입력하세요"
          }
          aria-label="내용"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md bg-surface"
          boxClassName="min-h-[3.75rem] rounded-md border border-border-strong px-3 py-2 text-body placeholder:text-text-3"
        />
        <button
          type="submit"
          disabled={saving}
          className="h-10 shrink-0 rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover disabled:opacity-50"
        >
          {saving ? "저장 중…" : "추가"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-label text-text-2">
        <DatePickerButton
          value={target}
          onChange={(picked) => {
            setTarget(picked);
            setSavedElsewhere(null);
          }}
          label="저장할 날짜 바꾸기"
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-semibold ${
            target === date
              ? "border-border-strong bg-surface text-text-2 hover:bg-surface-2"
              : "border-plan-bd bg-plan-bg text-plan-t"
          }`}
        >
          <CalendarIcon size={14} />
          {target === date ? (
            <span>{formatShortDate(date, today)} 일지에 저장</span>
          ) : (
            <span>
              {formatShortDate(target, today)} · {relativeDayLabel(target, today)} 일지에 저장
            </span>
          )}
        </DatePickerButton>
        <button
          type="button"
          onClick={() => onRequestMovie(movieIds, setMovieIds)}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2 font-semibold text-text-2 hover:bg-surface-2"
        >
          <FilmIcon />
          영화 태그
        </button>
        {movieIds.map((id) => (
          <span
            key={id}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-ink pr-1 pl-2 font-semibold text-on-ink"
          >
            {movieNames[id]}
            <button
              type="button"
              onClick={() => setMovieIds((prev) => prev.filter((x) => x !== id))}
              aria-label={`${movieNames[id]} 태그 떼기`}
              title="태그 떼기"
              className="inline-flex h-5 w-5 items-center justify-center rounded-sm hover:bg-ink-hover"
            >
              ×
            </button>
          </span>
        ))}

        <span className="inline-flex items-center gap-1.5">
          <span className="text-text-3">상태(선택)</span>
          <StatusPicker
            value={status}
            onChange={(next) => {
              setStatus(next);
              // 고른 다음 바로 이어서 쓰거나 Enter 로 저장할 수 있게 입력 칸으로 돌아간다
              contentRef.current?.focus();
            }}
          />
        </span>

        {target === date ? (
          <span className="text-text-3">미래 일정은 날짜를 바꿔 등록하세요</span>
        ) : (
          <button type="button" onClick={() => setTarget(date)} className="underline hover:text-text">
            {formatShortDate(date, today)}로 되돌리기
          </button>
        )}
      </div>

      {savedElsewhere && (
        <p role="status" className="text-label text-plan-t">
          {formatShortDate(savedElsewhere, today)} 일지에 저장했습니다.{" "}
          <Link href={logHref(savedElsewhere, today)} className="font-semibold underline">
            그 날짜 일지 열기
          </Link>
        </p>
      )}

      {message && (
        <p role="alert" className="text-label text-need-t">
          {message}
        </p>
      )}
    </form>
  );
}

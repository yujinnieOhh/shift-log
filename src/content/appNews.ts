/**
 * "앱 소식" — 개발자(유진)가 매니저들에게 알리는 글. 상단 바의 [앱 소식] 버튼을 누르면 보인다.
 * 새 업데이트 안내, 받은 피드백에 대한 답(확인했어요·고칠게요) 같은 것을 쓴다.
 *
 * 쓰는 법: 맨 위에 새 글을 추가하고 배포한다(DB 가 아니라 이 파일이 원본이다. 매장 계정으로는 쓸 수 없다).
 * - date: "YYYY-MM-DD" (영업일). 이 날짜부터 NEW_DAYS 일 동안 "새 소식":
 *   상단 바의 [앱 소식] 글자가 주황색이 되고, 창에서 위쪽에 크게 보인다. 지나면 창 아래 "지난 소식"으로 작게 남는다(지우지 않는다).
 *   공유 계정이라 "누가 읽었는지"로는 판단할 수 없어서, 기간으로 새 소식을 표시한다.
 * - time: "HH:mm" 올린 시각. 일지의 [알림] 줄과 창에 날짜와 함께 보인다. 없으면 날짜만.
 * - kind: 글 종류(창에서 작은 꼬리표로 보인다).
 * - body: 문단 목록. "- " 로 시작하는 문단은 글머리 목록으로 보인다.
 *
 * 글을 올린 날(부터 LOG_ALERT_DAYS 일 동안)의 일지 맨 위 [알림]에 "앱 소식에 새 글이 있습니다" 줄이 저절로 생긴다.
 * 매장 자체의 공지(성수기 안내 등)는 여기가 아니라 나중에 만들 "공지·일정" 패널에 쓴다.
 */

export type NewsKind = "업데이트" | "피드백 답변" | "안내";

export type NewsItem = {
  date: string;
  time?: string;
  kind: NewsKind;
  title: string;
  body: string[];
};

/** 새 소식으로 표시하는 기간(일). 올린 날 포함. */
export const NEW_DAYS = 7;

/**
 * 일지 [알림]에 띄우는 기간(일). 올린 날 포함. 1 = 올린 날 일지에만.
 * (매니저 의견을 받는 중: 1) 올린 날만 / 2) 7일 내내 → 7 로 바꾸면 된다)
 */
export const LOG_ALERT_DAYS = 1;

/** 최신 글이 위. */
export const APP_NEWS: NewsItem[] = [
  {
    date: "2026-12-07",
    kind: "안내",
    title: "개발자 -> 매장 안내 사항",
    body: [
      "- 새로운 기능이 생기는 등 변동사항이 생기면 여기를 통해 업데이트를 알림을 드릴게요!",
      "- 새로운 글이 등록되면 글씨가 주황색으로 바뀌고 7일간 유지됩니다. 회색글씨: 새로 확인할 내용 없음",
      "- 제가 새로운 글을 올리는 날 기준으로 해당일 일지에도 작성이 될건데(앱 업데이트 있음. 이런식으로) 1) 해당일에만 띄울지 2)7일 내내 띄울지 의견주세요",
    ],
  },
  {
    date: "2026-12-07",
    kind: "업데이트",
    title: "날짜 기준선 수정",
    body: [
      "날짜 기준선이 기존 00시에서 03시로 변경되었습니다.",
      "앱 내에서의 하루: 해당일 오전3시 ~ 다음날 오전 2:59",
      "극성수기 등 자정 넘어까지 매장이 운영되는 경우를 위해 수정된 사안입니다.",
    ],
  },
];

/** 최신순으로 정렬한 글 목록 (파일에 쓴 순서가 틀려도 날짜·시각으로 맞춘다) */
export function sortedNews(): NewsItem[] {
  const key = (n: NewsItem) => `${n.date} ${n.time ?? "99:99"}`;
  return APP_NEWS.map((n, i) => ({ n, i }))
    .sort((a, b) => key(b.n).localeCompare(key(a.n)) || a.i - b.i)
    .map(({ n }) => n);
}

/** 두 "YYYY-MM-DD" 사이 일수 (b - a) */
function daysBetween(a: string, b: string): number {
  const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** 그 글이 그 날짜 기준으로 아직 "새 소식"인지 */
export function isNewNews(item: NewsItem, today: string): boolean {
  const age = daysBetween(item.date, today);
  return age >= 0 && age < NEW_DAYS;
}

/** 그 날짜 일지의 [알림]에 띄울 글 (올린 날부터 LOG_ALERT_DAYS 일) */
export function newsAlertsOn(date: string): NewsItem[] {
  return sortedNews().filter((n) => {
    const age = daysBetween(n.date, date);
    return age >= 0 && age < LOG_ALERT_DAYS;
  });
}

/** 일지 [알림] 줄 등에서 [앱 소식] 창을 열 때 보내는 브라우저 이벤트 이름 */
export const OPEN_APP_NEWS_EVENT = "shiftlog:open-app-news";

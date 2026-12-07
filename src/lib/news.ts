import { dayOf, diffDays, toTimeString } from "@/lib/date";

/**
 * "앱 소식" — 개발자(유진)가 매니저들에게 알리는 글. 어드민 화면(/admin)에서 쓰고, DB(app_news)에 저장된다.
 * 매장 화면에서는 상단 바 [앱 소식] 버튼과 일지 맨 위 [알림]으로 보인다.
 *
 * - 등록 시각(posted_at)은 DB 가 저장하는 순간 분 단위로 찍는다. 고쳐도 바뀌지 않는다.
 * - 등록한 영업일부터 NEW_DAYS 일 동안 "새 소식": [앱 소식] 글자가 주황색, 창에서 위쪽에 크게.
 *   지나면 창 아래 "지난 소식"으로 작게 남는다. 공유 계정이라 "누가 읽었는지"로는 판단할 수 없어 기간으로 정한다.
 * - 등록한 날(부터 LOG_ALERT_DAYS 일)의 일지 맨 위 [알림]에 "앱 소식에 새 글이 있습니다" 줄이 저절로 생긴다.
 * - 매장 자체의 공지(성수기 안내 등)는 여기가 아니라 나중에 만들 "공지·일정" 패널에 쓴다.
 */

export const NEWS_KINDS = ["업데이트", "피드백 답변", "안내"] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export type NewsItem = {
  id: string;
  kind: NewsKind;
  title: string;
  /** 줄마다 한 문단. "- " 로 시작하는 줄은 글머리 목록 */
  body: string;
  posted_at: string;
  edited_at: string | null;
  /** 내림(매장 화면에서 안 보임). 어드민 화면에서만 보인다 */
  is_hidden: boolean;
  created_at: string;
};

/** 새 소식으로 표시하는 기간(일). 올린 날 포함. */
export const NEW_DAYS = 7;

/**
 * 일지 [알림]에 띄우는 기간(일). 올린 날 포함. 1 = 올린 날 일지에만.
 * (매니저 의견을 받는 중: 1) 올린 날만 / 2) 7일 내내 → 7 로 바꾸면 된다)
 */
export const LOG_ALERT_DAYS = 1;

/** 일지 [알림] 줄 등에서 [앱 소식] 창을 열 때 보내는 브라우저 이벤트 이름 */
export const OPEN_APP_NEWS_EVENT = "shiftlog:open-app-news";

/** 그 글을 올린 영업일 "YYYY-MM-DD" (새벽 3시 기준) */
export const newsDay = (n: Pick<NewsItem, "posted_at">) => dayOf(new Date(n.posted_at));

/** 그 글을 올린 시각 "HH:mm" */
export const newsTime = (n: Pick<NewsItem, "posted_at">) => toTimeString(n.posted_at);

/** 그 글이 그 날짜 기준으로 아직 "새 소식"인지 */
export function isNewNews(item: Pick<NewsItem, "posted_at">, today: string): boolean {
  const age = diffDays(newsDay(item), today);
  return age >= 0 && age < NEW_DAYS;
}

/** 그 날짜 일지의 [알림]에 띄울 글 (올린 날부터 LOG_ALERT_DAYS 일) */
export function newsAlertsOn(news: NewsItem[], date: string): NewsItem[] {
  return news.filter((n) => {
    const age = diffDays(newsDay(n), date);
    return !n.is_hidden && age >= 0 && age < LOG_ALERT_DAYS;
  });
}

import { Clarity } from "@/components/Clarity";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import { TopBar } from "@/components/TopBar";
import { ErrorLogger } from "@/components/UsageLoggers";

/** 로그인한 뒤의 화면들(일지·검색·영화·온도)이 함께 쓰는 틀. 로그인 화면에는 적용되지 않는다. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      {children}
      {/* 떠 있는 피드백 버튼이 화면 맨 아래 내용을 가리지 않도록 아래에 여백을 둔다 */}
      <div aria-hidden="true" className="h-20" />
      {/* 시범운영용: 모든 화면 오른쪽 아래의 피드백 버튼 */}
      <FeedbackWidget />
      {/* 시범운영용: 처리되지 못한 오류를 사용 로그에 남긴다 */}
      <ErrorLogger />
      {/* 시범운영용: 세션 녹화·히트맵 (배포본에서 ID 가 설정됐을 때만) */}
      <Clarity />
    </>
  );
}

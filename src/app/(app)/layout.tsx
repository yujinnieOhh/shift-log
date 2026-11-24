import { TopBar } from "@/components/TopBar";

/** 로그인한 뒤의 화면들(일지·검색·영화)이 함께 쓰는 틀. 로그인 화면에는 적용되지 않는다. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      {children}
    </>
  );
}

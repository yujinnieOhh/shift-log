import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";

// 본문 폰트(Pretendard)는 globals.css 에서 불러온다. 여기서는 숫자·시각용 모노 폰트만 로드.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "교대일지",
  description: "영화관 매니저 교대 인수인계 일지",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${geistMono.variable} h-full`}>
      {/* data-clarity-mask: Clarity 가 화면의 글자를 가려서 녹화하게 한다 (components/Clarity.tsx 참고) */}
      <body data-clarity-mask="true" className="flex min-h-full flex-col">
        {children}
      </body>
    </html>
  );
}

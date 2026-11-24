import Script from "next/script";

/**
 * Microsoft Clarity (세션 녹화·히트맵) 연결.
 * - NEXT_PUBLIC_CLARITY_ID 가 설정돼 있고, 실제 배포본(production)일 때만 켠다.
 *   개발 중인 내 컴퓨터에서의 사용은 녹화하지 않는다(시범운영 데이터에 내 테스트가 섞이지 않게).
 * - 화면의 글자는 가려서 녹화한다: 최상위 <body> 에 data-clarity-mask="true" 를 달아 두었다(app/layout.tsx).
 *   일지 내용·영화 이름 같은 글은 Clarity 에 전송되지 않고, 어디를 눌렀고 어디서 멈췄는지만 남는다.
 *   입력칸에 치는 내용은 Clarity 가 기본으로 가린다.
 */
export function Clarity() {
  const id = process.env.NEXT_PUBLIC_CLARITY_ID;
  if (!id || process.env.NODE_ENV !== "production") return null;
  // 프로젝트 ID 는 영문·숫자만. 그 밖의 글자가 섞여 있으면 스크립트에 넣지 않는다.
  if (!/^[a-z0-9]+$/i.test(id)) return null;

  return (
    <Script id="clarity-script" strategy="afterInteractive">
      {`(function(c,l,a,r,i,t,y){
  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "${id}");`}
    </Script>
  );
}

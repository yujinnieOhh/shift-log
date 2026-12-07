/**
 * 화면을 옮길 때(탭 전환 · 날짜 이동) 서버가 새 화면을 다 만들기 전까지 바로 보여 주는 자리 표시.
 * 이게 없으면 서버 응답이 올 때까지 이전 화면이 멈춘 듯 그대로 있어서 "눌렀는데 반응이 없다"고 느낀다.
 * 상단 메뉴(TopBar)는 레이아웃에 있어 그대로 남고, 본문 자리만 회색 막대로 채운다.
 * Next.js 가 메뉴 링크를 미리 받아 둘 때(prefetch) 이 화면도 함께 받아 두므로 누르는 즉시 바뀐다.
 */
export default function Loading() {
  const bar = "rounded-md bg-surface-2 motion-safe:animate-pulse";
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8" aria-busy="true">
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className={`h-9 w-56 ${bar}`} />
        <div className={`h-4 w-80 max-w-full ${bar}`} />
        <div className={`h-28 ${bar}`} />
        <div className={`h-12 ${bar}`} />
        <div className={`h-12 ${bar}`} />
        <div className={`h-12 ${bar}`} />
      </div>
    </main>
  );
}

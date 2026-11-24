import Link from "next/link";

/** 없는 주소로 들어왔을 때의 안내 화면. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col items-start gap-3 px-6 py-16">
      <h1 className="font-point text-title">페이지를 찾을 수 없습니다</h1>
      <p className="text-text-2">주소가 바뀌었거나, 지워진 영화·항목일 수 있습니다.</p>
      <Link
        href="/"
        className="inline-flex h-9 items-center rounded-md bg-ink px-4 font-semibold text-on-ink hover:bg-ink-hover"
      >
        오늘 일지로 가기
      </Link>
    </main>
  );
}

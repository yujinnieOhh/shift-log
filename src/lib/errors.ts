/**
 * 잡힌 오류에서 사람이 읽을 문구를 꺼낸다.
 * Supabase 가 돌려주는 오류는 Error 객체가 아니라 { message, code, ... } 모양의 일반 객체라서
 * String(e) 로 바꾸면 "[object Object]" 가 된다. 그래서 message 칸을 직접 읽는다.
 */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e !== null && "message" in e && typeof e.message === "string") return e.message;
  return String(e);
}

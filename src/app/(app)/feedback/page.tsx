import { redirect } from "next/navigation";

/** 예전 주소. 피드백 보기는 어드민 화면으로 옮겼다(어드민이 아니면 거기서 일지로 돌려보낸다). */
export default function OldFeedbackPage() {
  redirect("/admin/feedback");
}

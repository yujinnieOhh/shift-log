-- 교대일지 스키마 v1.5 — 날짜별 "기본 정보" 메모
-- 004 까지 실행한 프로젝트에 이어서 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행)

-- ===== 날짜별 기본 정보 =====
-- 일지 맨 위에 두는 자유 메모(그날의 스케줄·관람객·정산차 등). 날짜 하나에 메모 하나.
-- 아직 아무것도 고치지 않은 날짜는 행이 없고, 화면은 기본 문구([스케줄] [관람객] [정산차])를 보여 준다.
create table day_notes (
  note_date  date primary key,                      -- 일지 날짜 (KST, 앱이 명시 전달)
  content    text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_day_notes_updated before update on day_notes
  for each row execute function set_updated_at();

alter table day_notes enable row level security;
create policy "member all" on day_notes for all to authenticated using (is_member()) with check (is_member());

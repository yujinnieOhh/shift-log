-- 교대일지 스키마 v1.7 — 위클리 할 일을 고쳐도 지난 날짜 일지는 그대로
-- 006 까지 실행한 프로젝트에 이어서 실행한다. SQL Editor 에 그대로 붙여넣고 Run. (한 번만 실행해도 되고, 다시 실행해도 된다)

-- 할 일 고치기 = "오늘부터 새 규칙". 지난 날짜는 예전 이름·규칙 그대로 남긴다.
--  - 오늘 이전부터 있던 할 일: 예전 것은 어제로 끝내고(ends_on), 같은 순서의 새 할 일을 오늘부터 만든다.
--    오늘 이후 날짜에 이미 해 둔 체크는 새 할 일로 옮긴다(오늘 체크해 둔 것이 사라지지 않게).
--  - 오늘 만든 할 일: 지킬 지난 날짜가 없으므로 그 자리에서 고친다.
-- 세 단계(새로 만들기 · 체크 옮기기 · 예전 것 끝내기)가 한 번에 되거나 한 번에 안 되도록 함수 하나로 묶었다.
-- 보안: 호출한 사람 권한으로 실행(security invoker, 기본값) → 기존 RLS(명단에 있는 계정만)가 그대로 적용된다.
create or replace function revise_weekly_task(
  p_id             uuid,
  p_title          text,
  p_weekdays       smallint[],
  p_weeks_of_month smallint[],
  p_today          date            -- 앱이 KST 오늘을 명시 전달 (서버는 UTC 라 current_date 를 쓰지 않는다)
) returns weekly_tasks
language plpgsql as $$
declare
  old_row weekly_tasks;
  new_row weekly_tasks;
begin
  select * into old_row from weekly_tasks where id = p_id for update;
  if not found then
    raise exception 'weekly task % not found', p_id;
  end if;

  if old_row.starts_on >= p_today then
    update weekly_tasks
       set title = p_title, weekdays = p_weekdays, weeks_of_month = p_weeks_of_month
     where id = p_id
    returning * into new_row;
    return new_row;
  end if;

  insert into weekly_tasks (title, weekdays, weeks_of_month, sort_order, starts_on, ends_on)
  values (p_title, p_weekdays, p_weeks_of_month, old_row.sort_order, p_today, old_row.ends_on)
  returning * into new_row;

  update weekly_checks set task_id = new_row.id where task_id = p_id and check_date >= p_today;
  update weekly_tasks  set ends_on = p_today - 1 where id = p_id;
  return new_row;
end $$;

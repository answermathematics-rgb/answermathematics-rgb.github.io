-- 앤서수학 포털: 토요일 출결 체크 + 숙제 매일 나누기
-- 운영 DB(hddsyoaymvpfcloqthyv)에는 원장 OK 후 적용. 기존 테이블·함수는 portal_feed만 바뀜(키 2개 추가, 기존 키 그대로).

-- ───────── 공통 ─────────
create or replace function private.kst_now() returns timestamp language sql stable as
$$ select (now() at time zone 'Asia/Seoul') $$;
create or replace function private.kst_today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Seoul')::date $$;

-- 출석 규칙: app_state 'checkin_rules' (없으면 기본값: 토요일 8:30~13:30, 타임 9시·11시, 10분 넘으면 지각)
create or replace function private.checkin_rules() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select '{"days":[6],"open":"08:30","close":"13:30","slots":["09:00","11:00"],"late_min":10}'::jsonb
         || coalesce((select value::jsonb from app_state where key='checkin_rules'), '{}'::jsonb) $$;

-- 접속한 곳 비교용(같은 와이파이면 같은 값). IP 자체는 저장하지 않음
create or replace function private.client_place() returns text language plpgsql stable security definer set search_path to 'public','extensions' as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  if h is null then return null; end if;
  ip := coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', btrim(split_part(h->>'x-forwarded-for', ',', 1)));
  if coalesce(ip,'') = '' then return null; end if;
  return left(encode(extensions.digest('answer-place:' || ip, 'sha256'), 'hex'), 16);
end $$;

-- ───────── 1. 출결 ─────────
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  check_date date not null,
  checked_at timestamptz not null default now(),
  slot text,
  status text not null default '출석' check (status in ('출석','지각','취소')),
  by_teacher boolean not null default false,
  confirmed boolean not null default false,
  confirmed_at timestamptz,
  place text,
  created_at timestamptz not null default now(),
  unique (student_id, check_date)
);
alter table public.checkins enable row level security;
revoke all on public.checkins from anon, authenticated;
grant all on public.checkins to service_role;
create index if not exists checkins_date_idx on public.checkins(check_date);

-- 체크 시각 → 수업 타임·지각 판정 (타임 시작 45분 전부터 그 타임으로 봄)
create or replace function private.checkin_slot(p_t time, p_rules jsonb, out slot text, out late boolean) language plpgsql stable as $$
declare s text; st time;
begin
  slot := null; late := false;
  for s in select jsonb_array_elements_text(p_rules->'slots') order by 1 loop
    st := s::time;
    if slot is null or p_t >= st - interval '45 minutes' then slot := s; end if;
  end loop;
  if slot is not null then late := p_t > slot::time + make_interval(mins => coalesce((p_rules->>'late_min')::int, 10)); end if;
end $$;

-- 학생 화면용 오늘 출석 상태
create or replace function private.checkin_state(p_sid uuid, p_who text) returns json language plpgsql stable security definer set search_path to 'public','private' as $$
declare r jsonb := checkin_rules(); now_t timestamp := kst_now(); d date := kst_today(); day_ok boolean; open_ok boolean; c checkins; nxt date;
begin
  day_ok := extract(dow from d)::int in (select jsonb_array_elements_text(r->'days')::int);
  open_ok := day_ok and now_t::time between (r->>'open')::time and (r->>'close')::time;
  select * into c from checkins where student_id = p_sid and check_date = d;
  select min(x)::date into nxt from generate_series(d + 1, d + 7, interval '1 day') x
   where extract(dow from x)::int in (select jsonb_array_elements_text(r->'days')::int);
  return json_build_object('day_ok', day_ok, 'open', open_ok, 'can', open_ok and p_who = 'student' and c.id is null,
    'window', (r->>'open') || '~' || (r->>'close'), 'next_day', nxt,
    'today', case when c.id is null then null else json_build_object('at', c.checked_at, 'slot', c.slot, 'status', c.status) end,
    'recent', coalesce((select json_agg(json_build_object('date', x.check_date, 'at', x.checked_at, 'status', x.status) order by x.check_date desc)
                from (select * from checkins where student_id = p_sid and status <> '취소' order by check_date desc limit 6) x), '[]'::json));
end $$;

create or replace function public.portal_checkin(p_token text) returns json language plpgsql security definer set search_path to 'public','private' as $$
declare v_sid uuid; v_who text; r jsonb := checkin_rules(); now_t timestamp := kst_now(); d date := kst_today(); sl record; c checkins;
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null then raise exception '링크가 올바르지 않아요'; end if;
  if v_who <> 'student' then raise exception '출석 체크는 학생 링크에서만 할 수 있어요'; end if;
  if not extract(dow from d)::int in (select jsonb_array_elements_text(r->'days')::int) then raise exception '오늘은 출석 체크하는 날이 아니야'; end if;
  if now_t::time < (r->>'open')::time or now_t::time > (r->>'close')::time then
    raise exception '출석 체크는 %부터 %까지 돼', r->>'open', r->>'close'; end if;
  select * into c from checkins where student_id = v_sid and check_date = d;
  if c.id is not null then
    return json_build_object('ok', true, 'already', true, 'at', c.checked_at, 'slot', c.slot, 'status', c.status);
  end if;
  sl := checkin_slot(now_t::time, r);
  insert into checkins(student_id, check_date, slot, status, place)
  values (v_sid, d, sl.slot, case when sl.late then '지각' else '출석' end, client_place()) returning * into c;
  return json_build_object('ok', true, 'already', false, 'at', c.checked_at, 'slot', c.slot, 'status', c.status);
end $$;

-- 원장: 날짜별 출결 (기본 오늘, 오늘이 출석 요일 아니면 가장 최근 출석 요일)
create or replace function public.admin_checkins(p_admin text, p_date date default null) returns json language plpgsql stable security definer set search_path to 'public','private' as $$
declare r jsonb := checkin_rules(); d date; top_place text; top_n int; n_place int;
begin
  if not admin_ok(p_admin) then return null; end if;
  d := coalesce(p_date, (select max(x)::date from generate_series(kst_today() - 6, kst_today(), interval '1 day') x
                          where extract(dow from x)::int in (select jsonb_array_elements_text(r->'days')::int)), kst_today());
  select place, count(*) into top_place, top_n from checkins where check_date = d and place is not null and status <> '취소' and not by_teacher
   group by place order by count(*) desc limit 1;
  select count(*) into n_place from checkins where check_date = d and place is not null and not by_teacher;
  return json_build_object('date', d, 'rules', r,
    'items', coalesce((select json_agg(json_build_object('id', c.id, 'student_id', s.id, 'name', s.name, 'school', s.school, 'grade', s.grade,
        'at', c.checked_at, 'slot', c.slot, 'status', c.status, 'confirmed', c.confirmed, 'by_teacher', c.by_teacher,
        'odd_place', (n_place >= 3 and top_n >= 2 and c.place is not null and c.place <> top_place and not c.by_teacher))
        order by c.slot nulls last, c.checked_at) from checkins c join students s on s.id = c.student_id where c.check_date = d), '[]'::json),
    -- 최근 3주 같은 요일에 수업했는데 이 날 체크가 없는 학생
    'missing', coalesce((select json_agg(json_build_object('student_id', s.id, 'name', s.name, 'school', s.school, 'grade', s.grade) order by s.name)
        from students s where s.active and coalesce(s.grade,'') <> '데모'
          and exists (select 1 from lessons l where l.student_id = s.id and not l.hidden and l.lesson_date between d - 21 and d - 1
                       and extract(dow from l.lesson_date) = extract(dow from d))
          and not exists (select 1 from checkins c where c.student_id = s.id and c.check_date = d)), '[]'::json),
    'dates', coalesce((select json_agg(json_build_object('date', x.check_date, 'n', x.n) order by x.check_date desc)
        from (select check_date, count(*) filter (where status <> '취소') n from checkins group by check_date order by check_date desc limit 8) x), '[]'::json),
    'students', coalesce((select json_agg(json_build_object('id', s.id, 'name', s.name) order by s.name) from students s where s.active and coalesce(s.grade,'') <> '데모'), '[]'::json));
end $$;

create or replace function public.admin_checkin_set(p_admin text, p_id uuid, p_status text) returns boolean language plpgsql security definer set search_path to 'public','private' as $$
begin
  if not admin_ok(p_admin) then raise exception 'denied'; end if;
  if p_status not in ('출석','지각','취소') then raise exception 'bad status'; end if;
  update checkins set status = p_status, confirmed = true, confirmed_at = now() where id = p_id;
  return found;
end $$;

-- 원장이 대신 체크 (학생이 깜빡했을 때)
create or replace function public.admin_checkin_add(p_admin text, p_student uuid, p_date date, p_status text default '출석') returns uuid language plpgsql security definer set search_path to 'public','private' as $$
declare v_id uuid;
begin
  if not admin_ok(p_admin) then raise exception 'denied'; end if;
  if p_status not in ('출석','지각') then raise exception 'bad status'; end if;
  insert into checkins(student_id, check_date, status, by_teacher, confirmed, confirmed_at)
  values (p_student, p_date, p_status, true, true, now())
  on conflict (student_id, check_date) do update set status = excluded.status, confirmed = true, confirmed_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_checkin_rules(p_admin text, p_rules jsonb) returns jsonb language plpgsql security definer set search_path to 'public','private' as $$
declare r jsonb;
begin
  if not admin_ok(p_admin) then raise exception 'denied'; end if;
  r := jsonb_strip_nulls(jsonb_build_object(
    'days', case when jsonb_typeof(p_rules->'days') = 'array' then p_rules->'days' end,
    'open', p_rules->>'open', 'close', p_rules->>'close',
    'slots', case when jsonb_typeof(p_rules->'slots') = 'array' then p_rules->'slots' end,
    'late_min', (p_rules->>'late_min')::int));
  perform (r->>'open')::time, (r->>'close')::time;   -- 형식 검사
  insert into app_state(key, value, updated_at) values ('checkin_rules', r::text, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return checkin_rules();
end $$;

-- ───────── 2. 숙제 매일 나누기 ─────────
alter table public.homework_batches add column if not exists start_no int not null default 1;
alter table public.homework_batches add column if not exists rest_dows int[] not null default '{}';
alter table public.homework add column if not exists qty int;
alter table public.homework add column if not exists ranges int4range[];

-- 정수 배열 → "12~15, 20" 형식
create or replace function private.ranges_label(p int[]) returns text language plpgsql immutable as $$
declare out_ text := ''; i int; a int; b int;
begin
  if p is null or array_length(p,1) is null then return ''; end if;
  a := p[1]; b := p[1];
  for i in 2 .. array_length(p,1) + 1 loop
    if i <= array_length(p,1) and p[i] = b + 1 then b := p[i];
    else
      out_ := out_ || case when out_ = '' then '' else ', ' end || case when a = b then a::text else a || '~' || b end;
      if i <= array_length(p,1) then a := p[i]; b := p[i]; end if;
    end if;
  end loop;
  return out_;
end $$;

-- 하루치로 나누기. p_from부터(기본: 시작일) 다음 수업 전날까지, 쉬는 요일 빼고 균등 분배.
-- 이미 체크한 날은 그대로 두고, 남은 번호만 다시 나눔.
create or replace function private.hw_distribute(p_batch uuid, p_from date default null) returns int language plpgsql security definer set search_path to 'public','private' as $$
declare b homework_batches; days date[]; d date; last_day date; first_day date; left_nums int[]; n int; k int; i int; take int; pos int := 1; chunk int[]; made int := 0;
begin
  select * into b from homework_batches where id = p_batch;
  if not found then return 0; end if;
  delete from homework where batch_id = b.id and not done;
  select coalesce(array_agg(x order by x), '{}') into left_nums
    from generate_series(b.start_no, b.start_no + b.total - 1) x
   where not exists (select 1 from homework h, unnest(h.ranges) rg where h.batch_id = b.id and h.done and rg @> x);
  n := coalesce(array_length(left_nums, 1), 0);
  if n = 0 then return 0; end if;
  first_day := greatest(coalesce(p_from, b.start_date), b.start_date);
  last_day := greatest(b.due_date - 1, first_day);
  select coalesce(array_agg(x::date order by x), '{}') into days from generate_series(first_day, last_day, interval '1 day') x
   where not (extract(dow from x)::int = any(b.rest_dows));
  if coalesce(array_length(days,1),0) = 0 then
    select array_agg(x::date order by x) into days from generate_series(first_day, last_day, interval '1 day') x;
  end if;
  k := least(array_length(days, 1), n);   -- 분량보다 날이 많으면 앞에서부터 하루 1개씩
  for i in 1 .. k loop
    take := n / k + case when i <= n % k then 1 else 0 end;
    chunk := left_nums[pos : pos + take - 1];
    pos := pos + take;
    insert into homework(student_id, batch_id, due_date, content, created_by, batch, qty, ranges)
    values (b.student_id, b.id, days[i], b.title || ' ' || ranges_label(chunk) || b.unit, b.created_by, b.title, take,
            (select array_agg(int4range(lo, hi + 1)) from (select min(v) lo, max(v) hi from (select v, v - row_number() over (order by v) g from unnest(chunk) v) q group by g order by min(v)) z));
    made := made + 1;
  end loop;
  update homework_batches set distributed = true where id = b.id;
  return made;
end $$;

-- 다음 수업 날짜 추정: 최근 5주 수업·출석 요일 중 내일 이후 가장 가까운 날
create or replace function private.next_class_guess(p_sid uuid) returns date language sql stable security definer set search_path to 'public','private' as $$
  with dows as (
    select distinct extract(dow from lesson_date)::int dw from lessons where student_id = p_sid and not hidden and lesson_date >= kst_today() - 35
    union select distinct extract(dow from check_date)::int from checkins where student_id = p_sid and status <> '취소' and check_date >= kst_today() - 35)
  select min(x)::date from generate_series(kst_today() + 1, kst_today() + 14, interval '1 day') x where extract(dow from x)::int in (select dw from dows) $$;

-- 학생·학부모 화면용 숙제 계획
create or replace function private.hw_state(p_sid uuid) returns json language sql stable security definer set search_path to 'public','private' as $$
  select json_build_object(
    'today', kst_today(),
    'next_class_guess', next_class_guess(p_sid),
    'plans', coalesce((select json_agg(json_build_object(
        'id', b.id, 'title', b.title, 'unit', b.unit, 'from', b.start_no, 'to', b.start_no + b.total - 1, 'total', b.total,
        'start', b.start_date, 'due', b.due_date, 'by', b.created_by, 'rest', b.rest_dows,
        'done_units', (select coalesce(sum(qty),0) from homework h where h.batch_id = b.id and h.done),
        'items', coalesce((select json_agg(json_build_object('id', h.id, 'date', h.due_date, 'label', h.content, 'qty', h.qty, 'done', h.done, 'done_at', h.done_at) order by h.due_date, h.created_at)
                  from homework h where h.batch_id = b.id), '[]'::json)) order by b.due_date, b.created_at)
      from homework_batches b where b.student_id = p_sid and b.due_date >= kst_today() - 1), '[]'::json)) $$;

create or replace function public.portal_hw_create(p_token text, p_title text, p_from int, p_to int, p_unit text, p_due date, p_rest int[] default '{}') returns json language plpgsql security definer set search_path to 'public','private' as $$
declare v_sid uuid; v_who text; nb uuid; t text := btrim(coalesce(p_title,'')); u text := coalesce(nullif(btrim(p_unit),''),'쪽');
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null then raise exception '링크가 올바르지 않아요'; end if;
  if v_who <> 'student' then raise exception '숙제 나누기는 학생 링크에서 할 수 있어요'; end if;
  if t = '' or length(t) > 40 then raise exception '교재 이름을 적어줘 (40자까지)'; end if;
  if u not in ('쪽','번','장','문항') then raise exception '단위는 쪽·번·장 중에서 골라줘'; end if;
  if p_from is null or p_to is null or p_from < 0 or p_to < p_from then raise exception '범위를 확인해줘 (시작 ≤ 끝)'; end if;
  if p_to - p_from + 1 > 1000 then raise exception '범위가 너무 커 (1000개까지)'; end if;
  if p_due is null or p_due <= kst_today() or p_due > kst_today() + 21 then raise exception '다음 수업 날짜는 내일부터 3주 안으로 골라줘'; end if;
  if (select count(*) from homework_batches where student_id = v_sid and due_date >= kst_today()) >= 8 then raise exception '진행 중인 숙제가 너무 많아. 끝난 건 지워줘'; end if;
  insert into homework_batches(student_id, title, unit, total, start_no, start_date, due_date, mode, created_by, rest_dows, range_label)
  values (v_sid, t, u, p_to - p_from + 1, p_from, kst_today(), p_due, 'even', 'student',
          coalesce((select array_agg(distinct x) from unnest(p_rest) x where x between 0 and 6), '{}'),
          p_from || '~' || p_to || u)
  returning id into nb;
  perform hw_distribute(nb);
  return hw_state(v_sid);
end $$;

create or replace function public.portal_hw_check(p_token text, p_item uuid, p_done boolean) returns json language plpgsql security definer set search_path to 'public','private' as $$
declare v_sid uuid; v_who text;
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null or v_who <> 'student' then raise exception '학생 링크에서만 체크할 수 있어요'; end if;
  update homework set done = p_done, done_at = case when p_done then now() else null end
   where id = p_item and student_id = v_sid and batch_id is not null;
  if not found then raise exception '없는 숙제야'; end if;
  return hw_state(v_sid);
end $$;

-- 밀린 것 포함해 남은 분량을 오늘부터 다시 나눔 (다음 수업 날짜를 바꿀 수도 있음)
create or replace function public.portal_hw_rebalance(p_token text, p_batch uuid, p_due date default null) returns json language plpgsql security definer set search_path to 'public','private' as $$
declare v_sid uuid; v_who text;
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null or v_who <> 'student' then raise exception '학생 링크에서만 할 수 있어요'; end if;
  if p_due is not null and (p_due <= kst_today() or p_due > kst_today() + 21) then raise exception '다음 수업 날짜는 내일부터 3주 안으로 골라줘'; end if;
  update homework_batches set due_date = coalesce(p_due, due_date) where id = p_batch and student_id = v_sid;
  if not found then raise exception '없는 숙제야'; end if;
  perform hw_distribute(p_batch, kst_today());
  return hw_state(v_sid);
end $$;

create or replace function public.portal_hw_delete(p_token text, p_batch uuid) returns json language plpgsql security definer set search_path to 'public','private' as $$
declare v_sid uuid; v_who text;
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null or v_who <> 'student' then raise exception '학생 링크에서만 할 수 있어요'; end if;
  if not exists (select 1 from homework_batches where id = p_batch and student_id = v_sid and created_by = 'student') then raise exception '지울 수 없는 숙제야'; end if;
  delete from homework where batch_id = p_batch;
  delete from homework_batches where id = p_batch;
  return hw_state(v_sid);
end $$;

-- 원장: 학생별 숙제 진행 (제때 체크했는지 포함)
create or replace function public.admin_homework(p_admin text) returns json language plpgsql stable security definer set search_path to 'public','private' as $$
begin
  if not admin_ok(p_admin) then return null; end if;
  return coalesce((select json_agg(x order by x->>'name') from (
    select json_build_object('name', s.name, 'school', s.school, 'grade', s.grade, 'plans', json_agg(json_build_object(
      'title', b.title, 'range', b.range_label, 'due', b.due_date, 'total', b.total,
      'done', (select coalesce(sum(qty),0) from homework h where h.batch_id = b.id and h.done),
      'should', (select coalesce(sum(qty),0) from homework h where h.batch_id = b.id and h.due_date < kst_today()),
      'days', (select count(*) from homework h where h.batch_id = b.id),
      'on_time', (select count(*) from homework h where h.batch_id = b.id and h.done and (h.done_at at time zone 'Asia/Seoul')::date <= h.due_date),
      'late', (select count(*) from homework h where h.batch_id = b.id and h.done and (h.done_at at time zone 'Asia/Seoul')::date > h.due_date)
    ) order by b.due_date)) x
    from homework_batches b join students s on s.id = b.student_id
    where b.due_date >= kst_today() - 2 and b.mode <> 'self'
    group by s.id, s.name, s.school, s.grade) t), '[]'::json);
end $$;

-- ───────── 3. portal_feed: 기존 내용 그대로 + checkin, hw ─────────
create or replace function public.portal_feed(p_token text) returns json language plpgsql stable security definer set search_path to 'public','private' as $function$
declare v_sid uuid; v_who text; s students; r json;
begin
  select sid, who into v_sid, v_who from portal_resolve(p_token);
  if v_sid is null then return null; end if;
  select * into s from students where id = v_sid;
  select json_build_object(
    'who', v_who,
    'student', json_build_object('name', s.name, 'grade', s.grade, 'school', s.school),
    'announcements', portal_announcements(v_sid, v_who),
    'cycle', (select json_build_object('total', e.package_sessions, 'used', e.used_sessions,
                 'label', e.cycle_label, 'start', e.start_date,
                 'pay', case when v_who='parent' then e.pay_status else null end)
              from enrollments e where e.student_id=v_sid and e.is_current order by e.start_date desc nulls last limit 1),
    'lessons', coalesce((select json_agg(json_build_object(
        'date', l.lesson_date, 'content', l.content, 'homework', l.homework, 'status', l.status,
        'reason', case when v_who='parent' then l.absence_reason else null end,
        'deducted', l.deducted, 'cycle_no', l.cycle_no, 'completion', l.completion_pct, 'hw_done', l.homework_done)
        order by l.lesson_date desc) from (select * from lessons where student_id=v_sid and not hidden order by lesson_date desc limit 40) l), '[]'::json),
    'videos', coalesce((select json_agg(json_build_object('date', v.submit_date, 'title', v.title, 'status', v.status,
        'feedback', v.feedback, 'stars', v.stars) order by v.created_at desc)
        from (select * from videos where student_id=v_sid order by created_at desc limit 30) v), '[]'::json),
    'analyses', coalesce((select json_agg(json_build_object('exam', x.exam_name, 'date', x.exam_date, 'summary', x.summary,
        'strengths', x.strengths, 'weaknesses', x.weaknesses, 'next', x.next_steps) order by x.exam_date desc nulls last, x.created_at desc)
        from exam_analyses x where x.student_id=v_sid and x.visible), '[]'::json),
    'checkin', checkin_state(v_sid, v_who),
    'hw', hw_state(v_sid)
  ) into r;
  return r;
end $function$;

-- ───────── 권한 ─────────
revoke execute on function private.kst_now(), private.kst_today(), private.checkin_rules(), private.client_place(),
  private.checkin_slot(time, jsonb), private.checkin_state(uuid, text), private.ranges_label(int[]),
  private.hw_distribute(uuid, date), private.next_class_guess(uuid), private.hw_state(uuid) from public;
revoke execute on function public.portal_checkin(text), public.admin_checkins(text, date), public.admin_checkin_set(text, uuid, text),
  public.admin_checkin_add(text, uuid, date, text), public.admin_checkin_rules(text, jsonb),
  public.portal_hw_create(text, text, int, int, text, date, int[]), public.portal_hw_check(text, uuid, boolean),
  public.portal_hw_rebalance(text, uuid, date), public.portal_hw_delete(text, uuid), public.admin_homework(text) from public;
grant execute on function public.portal_checkin(text), public.admin_checkins(text, date), public.admin_checkin_set(text, uuid, text),
  public.admin_checkin_add(text, uuid, date, text), public.admin_checkin_rules(text, jsonb),
  public.portal_hw_create(text, text, int, int, text, date, int[]), public.portal_hw_check(text, uuid, boolean),
  public.portal_hw_rebalance(text, uuid, date), public.portal_hw_delete(text, uuid), public.admin_homework(text) to anon, authenticated;

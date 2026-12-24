-- Coworker groups: people share the kind of problem, never an amount or a name.
-- As before, no table has grants or policies. Only the functions below reach them.

create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  code_hash  bytea unique,
  is_demo    boolean not null default false,
  created_by text references auth."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  check (is_demo or code_hash is not null)
);
create index groups_demo_idx on public.groups (created_at) where is_demo;
create index groups_created_by_idx on public.groups (created_by);

create table public.group_members (
  group_id  uuid not null references public.groups(id) on delete cascade,
  user_id   text not null references auth."user"(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.group_reports (
  group_id uuid not null references public.groups(id) on delete cascade,
  month    date not null check (extract(day from month) = 1),
  kind     text not null check (kind in ('small-gap', 'hours-missing', 'extra-missing', 'overtime-wrong', 'rate-wrong', 'allowance-missing', 'new-deduction', 'deduction-up')),
  reporter text not null,
  primary key (group_id, month, kind, reporter)
);

create table public.answer_feedback (
  id       bigint generated always as identity primary key,
  answer   text not null check (answer in ('yes', 'no', 'not-sure')),
  kind     text not null check (kind ~ '^[a-z-]{1,40}$'),
  own_test boolean not null,
  sent_on  date not null default current_date
);
create index answer_feedback_sent_idx on public.answer_feedback (sent_on);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_reports enable row level security;
alter table public.answer_feedback enable row level security;
revoke all on public.groups, public.group_members, public.group_reports, public.answer_feedback from public, anon, authenticated;

-- The one place where reports are counted. Below five it says nothing, and above that only a range.
create function private.pattern(p_group uuid, p_month date) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'people', case when n < 10 then '5 to 9' when n < 20 then '10 to 19' else '20 or more' end) order by kind), '[]'::jsonb)
  from (select kind, count(*) as n from public.group_reports where group_id = p_group and month = p_month group by kind having count(*) >= 5) c
$$;

create function private.this_month() returns date
language sql stable set search_path = '' as $$ select date_trunc('month', now())::date $$;

create function private.need_member(p_group uuid) returns text
language plpgsql stable set search_path = '' as $$
declare v_user text := auth.uid();
begin
  if v_user is null then raise exception 'sign_in_first' using errcode = '42501'; end if;
  -- The same answer whether the group exists or not, so nobody can probe for groups.
  if not exists (select 1 from public.group_members m join public.groups g on g.id = m.group_id where m.group_id = p_group and m.user_id = v_user and not g.is_demo) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return v_user;
end $$;

-- However a membership ends (leaving, or deleting the account), the person's reports go with it.
create function private.forget_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.group_reports where group_id = old.group_id and reporter = old.user_id;
  return old;
end $$;
create trigger forget_reports after delete on public.group_members for each row execute function private.forget_reports();

revoke all on function private.pattern(uuid, date), private.this_month(), private.need_member(uuid), private.forget_reports() from public;

-- Example group: each visitor gets a copy with four invented coworkers. No account needed.
create function public.open_demo_group() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(724092);
  delete from public.groups where is_demo and created_at < now() - interval '1 day';
  if (select count(*) from public.groups where is_demo and created_at >= date_trunc('day', now())) >= 500 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;
  insert into public.groups (is_demo) values (true) returning id into v_id;
  insert into public.group_reports (group_id, month, kind, reporter)
    select v_id, private.this_month(), 'small-gap', 'example-' || n from generate_series(1, 4) as n;
  return jsonb_build_object('group', v_id, 'patterns', private.pattern(v_id, private.this_month()));
end $$;

create function public.set_demo_report(p_group uuid, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.groups where id = p_group and is_demo) then raise exception 'demo_ended' using errcode = 'P0002'; end if;
  if p_on then
    insert into public.group_reports (group_id, month, kind, reporter) values (p_group, private.this_month(), 'small-gap', 'visitor') on conflict do nothing;
  else
    delete from public.group_reports where group_id = p_group and reporter = 'visitor';
  end if;
  return jsonb_build_object('group', p_group, 'patterns', private.pattern(p_group, private.this_month()));
end $$;

-- Real groups. The invite code is shown once and only its hash is kept.
create function public.create_group() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user text := auth.uid(); v_id uuid; v_code text := '';
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if v_user is null then raise exception 'sign_in_first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(724093, hashtext(v_user));
  if (select count(*) from public.group_members where user_id = v_user) >= 5 then raise exception 'too_many_groups' using errcode = 'P0001'; end if;
  if (select count(*) from public.groups where created_by = v_user and created_at > now() - interval '1 day') >= 5 then raise exception 'daily_limit' using errcode = 'P0001'; end if;
  for i in 1..12 loop v_code := v_code || substr(letters, 1 + private.pick(length(letters)), 1); end loop;
  insert into public.groups (code_hash, created_by) values (sha256(convert_to(v_code, 'UTF8')), v_user) returning id into v_id;
  insert into public.group_members (group_id, user_id) values (v_id, v_user);
  return jsonb_build_object('group', v_id, 'code', v_code);
end $$;

create function public.join_group(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_user text := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'sign_in_first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(724093, hashtext(v_user));
  select id into v_id from public.groups
    where code_hash = sha256(convert_to(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g'), 'UTF8')) and not is_demo;
  if v_id is null then raise exception 'no_such_group' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.group_members where group_id = v_id and user_id = v_user) then
    if (select count(*) from public.group_members where user_id = v_user) >= 5 then raise exception 'too_many_groups' using errcode = 'P0001'; end if;
    insert into public.group_members (group_id, user_id) values (v_id, v_user);
  end if;
  return jsonb_build_object('group', v_id);
end $$;

create function public.my_groups() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user text := auth.uid();
begin
  if v_user is null then raise exception 'sign_in_first' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('group', group_id, 'joined', joined_at::date) order by joined_at), '[]'::jsonb) from public.group_members where user_id = v_user);
end $$;

-- What a member may see: patterns of five or more, and their own reports.
create function public.group_pattern(p_group uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user text := private.need_member(p_group);
begin
  return jsonb_build_object(
    'patterns', private.pattern(p_group, p_month),
    'mine', (select coalesce(jsonb_agg(kind order by kind), '[]'::jsonb) from public.group_reports where group_id = p_group and month = p_month and reporter = v_user));
end $$;

create function public.set_group_report(p_group uuid, p_month date, p_kind text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_user text := private.need_member(p_group);
begin
  if p_month is null or p_month <> date_trunc('month', p_month)::date or p_month > private.this_month() or p_month < private.this_month() - interval '12 months' then
    raise exception 'bad_month' using errcode = '22023';
  end if;
  if p_on then
    insert into public.group_reports (group_id, month, kind, reporter) values (p_group, p_month, p_kind, v_user) on conflict do nothing;
  else
    delete from public.group_reports where group_id = p_group and month = p_month and kind = p_kind and reporter = v_user;
  end if;
  return public.group_pattern(p_group, p_month);
end $$;

-- Leaving takes back everything the person reported there. An empty group is removed.
create function public.leave_group(p_group uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_user text := private.need_member(p_group);
begin
  delete from public.group_members where group_id = p_group and user_id = v_user;
  delete from public.groups g where g.id = p_group and not exists (select 1 from public.group_members m where m.group_id = g.id);
  return jsonb_build_object('left', true);
end $$;

-- "Was this right?": the answer and the kind of mistake, nothing else.
create function public.give_feedback(p_answer text, p_kind text, p_own_test boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(724094);
  if (select count(*) from public.answer_feedback where sent_on = current_date) >= 1000 then raise exception 'daily_limit' using errcode = 'P0001'; end if;
  insert into public.answer_feedback (answer, kind, own_test) values (p_answer, p_kind, coalesce(p_own_test, false));
  return jsonb_build_object('saved', true);
end $$;

create or replace function public.accuracy_totals() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'visitors', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) as n from public.challenge_results where not own_test group by outcome) v), '{}'::jsonb),
    'ownTests', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) as n from public.challenge_results where own_test group by outcome) t), '{}'::jsonb),
    'feedback', coalesce((select jsonb_object_agg(answer, n) from (select answer, count(*) as n from public.answer_feedback where not own_test group by answer) f), '{}'::jsonb))
$$;

revoke all on function public.open_demo_group(), public.set_demo_report(uuid, boolean), public.create_group(), public.join_group(text), public.my_groups(),
  public.group_pattern(uuid, date), public.set_group_report(uuid, date, text, boolean), public.leave_group(uuid), public.give_feedback(text, text, boolean) from public;
grant execute on function public.open_demo_group(), public.set_demo_report(uuid, boolean), public.give_feedback(text, text, boolean) to anon, authenticated;
grant execute on function public.create_group(), public.join_group(text), public.my_groups(), public.group_pattern(uuid, date),
  public.set_group_report(uuid, date, text, boolean), public.leave_group(uuid) to authenticated;

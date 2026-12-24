-- "Try to fool it": the database hides a mistake, the app gets one answer.
-- Tables have no grants and no policies on purpose. Only the functions below reach them.

create schema private;

create table public.challenges (
  id          uuid primary key default gen_random_uuid(),
  hidden      text not null check (hidden in ('missing-shift', 'no-evening-extra', 'extra-break', 'old-rate', 'rounded-down', 'minutes-as-decimals', 'unknown')),
  detail      text not null,
  sealed      boolean not null,
  own_test    boolean not null,
  should_pay  bigint not null,
  inputs      jsonb not null,
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
create index challenges_created_idx on public.challenges (created_at);
alter table public.challenges enable row level security;

-- Kept after the challenge itself is cleared away. Holds no pay amounts.
create table public.challenge_results (
  challenge_id uuid primary key,
  outcome      text not null check (outcome in ('right', 'rightly-unsure', 'unsure', 'wrong')),
  sealed       boolean not null,
  own_test     boolean not null,
  answered_on  date not null default current_date
);
alter table public.challenge_results enable row level security;

revoke all on public.challenges, public.challenge_results from public, anon, authenticated;

-- A whole number from 0 to n - 1, from a strong random source so the choice cannot be predicted.
create function private.pick(n integer) returns integer
language sql volatile set search_path = '' as $$
  select ((('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint & 2147483647) % n)::integer
$$;

-- The referee's own pay calculation. It counts minutes one by one and shares no code with the app.
create function private.referee_pay(p_rules jsonb, p_shifts jsonb, p_mistake text default 'none', p_target integer default 0) returns bigint
language sql immutable set search_path = '' as $$
  with rules as (
    select case when p_mistake = 'old-rate' then (p_rules->>'previousRate')::numeric else (p_rules->>'rate')::numeric end as rate,
           case when p_mistake = 'no-evening-extra' then 0 else (p_rules#>>'{evening,extraPerHour}')::numeric end as evening_rate,
           (p_rules#>>'{evening,start}')::integer as evening_from,
           (p_rules#>>'{evening,end}')::integer as evening_to,
           (p_rules#>>'{overtime,afterMinutesPerWeek}')::numeric as week_limit,
           (p_rules#>>'{overtime,percent}')::numeric as percent
  ), clocked as (
    select date_trunc('week', (s->>'date')::timestamp) as week,
           count(*) - (s->>'breakMinutes')::integer as minutes,
           count(*) filter (where m % 1440 >= r.evening_from or m % 1440 < r.evening_to) as evening
    from rules r
    cross join jsonb_array_elements(p_shifts) with ordinality as t(s, n)
    cross join lateral generate_series(
      (s->>'start')::integer,
      (s->>'end')::integer + case when (s->>'end')::integer <= (s->>'start')::integer then 1440 else 0 end - 1) as m
    where not (p_mistake = 'missing-shift' and n = p_target)
    group by n, s
  ), entered as (
    select week, evening,
           case p_mistake
             when 'extra-break' then minutes - 30
             when 'rounded-down' then minutes - minutes % 30
             when 'minutes-as-decimals' then (minutes / 60) * 60 + (minutes % 60) * 0.6
             else minutes
           end::numeric as minutes
    from clocked
  ), paid as (
    select week, minutes,
           -- Misreading a clock time changes basic hours only: evening hours are their own line.
           case when p_mistake = 'minutes-as-decimals' then evening else least(evening, minutes) end as evening
    from entered
  ), weeks as (
    select sum(minutes) as minutes, sum(evening) as evening from paid group by week
  )
  select (
    round(sum(w.minutes) * r.rate / 60)
    + round(sum(w.evening) * r.evening_rate / 60)
    + sum(case when w.minutes > r.week_limit
        then round((w.minutes * r.rate + w.evening * r.evening_rate) * (w.minutes - r.week_limit) * (r.percent - 100) / (w.minutes * 6000))
        else 0 end)
  )::bigint
  from weeks w cross join rules r
  group by r.rate, r.evening_rate
$$;

revoke all on function private.pick(integer), private.referee_pay(jsonb, jsonb, text, integer) from public;

-- Makes an invented payslip, hides one mistake in it, and returns only what the app may see.
create function public.create_challenge(p_mistake text default 'random', p_own_test boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  kinds constant text[] := array['missing-shift', 'no-evening-extra', 'extra-break', 'old-rate', 'rounded-down', 'minutes-as-decimals', 'unknown'];
  v_hidden text := p_mistake;
  v_rate integer; v_target integer; v_count integer;
  v_rules jsonb; v_shifts jsonb; v_inputs jsonb;
  v_should bigint; v_paid bigint; v_id uuid; v_detail text;
begin
  if p_mistake is null or (p_mistake <> 'random' and p_mistake <> all (kinds)) then
    raise exception 'unknown_choice' using errcode = '22023';
  end if;

  -- One at a time, so the daily limit holds when many people press the button together.
  perform pg_advisory_xact_lock(724091);
  delete from public.challenges where created_at < now() - interval '1 day';
  if (select count(*) from public.challenges where created_at >= date_trunc('day', now())) >= 500 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  if p_mistake = 'random' then v_hidden := kinds[1 + private.pick(array_length(kinds, 1))]; end if;

  loop
    v_rate := 1500 + 5 * private.pick(221);
    v_rules := jsonb_build_object(
      'currency', 'USD', 'rate', v_rate, 'previousRate', v_rate - 30 - 5 * private.pick(13), 'weekStartsOn', 1,
      'overtime', jsonb_build_object('afterMinutesPerWeek', 2400, 'percent', 150, 'includesExtras', true),
      'evening', jsonb_build_object('start', 1200, 'end', 360, 'extraPerHour', 100 + 5 * private.pick(31)));
    select jsonb_agg(jsonb_build_object('id', 's' || n, 'date', to_char(d, 'YYYY-MM-DD'), 'start', s, 'end', s + len, 'breakMinutes', b, 'sureness', 'sure') order by n)
      into v_shifts
      from (
        select n, date '2026-11-30' + (n - 1) + case when n > 5 then 2 else 0 end as d,
               780 + 15 * private.pick(9) as s, 435 + 15 * private.pick(7) as len, 30 * private.pick(2) as b
        from generate_series(1, 10) as n
      ) made;
    v_count := jsonb_array_length(v_shifts);
    v_target := 1 + private.pick(v_count);
    v_should := private.referee_pay(v_rules, v_shifts);
    v_paid := case when v_hidden = 'unknown' then v_should - 500 - private.pick(11501)
                   else private.referee_pay(v_rules, v_shifts, v_hidden, v_target) end;
    exit when v_paid <> v_should;
  end loop;

  v_detail := case v_hidden
    when 'missing-shift' then 'The shift on ' || to_char((v_shifts->(v_target - 1)->>'date')::date, 'FMDay FMDD FMMonth') || ' was left out'
    when 'no-evening-extra' then 'The evening extra was not paid'
    when 'extra-break' then 'An extra 30-minute break was taken off each shift'
    when 'old-rate' then 'The old hourly rate was used'
    when 'rounded-down' then 'Each shift was rounded down to the half hour'
    when 'minutes-as-decimals' then 'Minutes were typed as decimals, such as 7.45 for 7 hours 45 minutes'
    else 'A made-up amount that no known mistake caused' end;
  v_inputs := jsonb_build_object('rules', v_rules, 'shifts', v_shifts, 'paid', v_paid);

  insert into public.challenges (hidden, detail, sealed, own_test, should_pay, inputs)
  values (v_hidden, v_detail, p_mistake = 'random', coalesce(p_own_test, false), v_should, v_inputs)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'sealed', p_mistake = 'random', 'input', v_inputs);
end $$;

-- Takes one answer, records how it did, and only then says what was hidden.
create function public.submit_challenge_answer(p_challenge uuid, p_answer text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.challenges;
  v_outcome text;
begin
  if p_answer is null or p_answer !~ '^[a-z-]{1,40}$' or p_answer = 'unknown' then
    raise exception 'bad_answer' using errcode = '22023';
  end if;
  update public.challenges set answered_at = now() where id = p_challenge and answered_at is null returning * into c;
  if not found then raise exception 'not_open' using errcode = 'P0002'; end if;

  v_outcome := case
    when p_answer = c.hidden then 'right'
    when p_answer = 'unsure' and c.hidden = 'unknown' then 'rightly-unsure'
    when p_answer = 'unsure' then 'unsure'
    else 'wrong' end;
  insert into public.challenge_results (challenge_id, outcome, sealed, own_test) values (c.id, v_outcome, c.sealed, c.own_test);
  return jsonb_build_object('outcome', v_outcome, 'hidden', c.hidden, 'detail', c.detail, 'shouldPay', c.should_pay);
end $$;

-- Counts only. Our own test runs are never mixed with visitors' challenges.
create function public.accuracy_totals() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'visitors', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) as n from public.challenge_results where not own_test group by outcome) v), '{}'::jsonb),
    'ownTests', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) as n from public.challenge_results where own_test group by outcome) t), '{}'::jsonb))
$$;

revoke all on function public.create_challenge(text, boolean), public.submit_challenge_answer(uuid, text), public.accuracy_totals() from public;
grant execute on function public.create_challenge(text, boolean), public.submit_challenge_answer(uuid, text), public.accuracy_totals() to anon, authenticated;

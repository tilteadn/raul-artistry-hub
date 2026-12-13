-- Visitor statistics: safe recording and server-side totals.
--
-- Until now the public site inserted straight into public.visitors under the
-- policy "Anyone can insert visitors" (WITH CHECK true). With the anon key in
-- the bundle anyone could write any row: backdated created_at, made-up
-- countries, texts of any length, as many rows as they liked. The admin panel
-- then downloaded every row with select('*'), which PostgREST caps at
-- max_rows (1000), so past that count the totals silently stopped growing.
--
-- Now:
--   * anon can no longer touch the table; visits are recorded through
--     public.track_visit(), which stamps created_at itself, trims every text,
--     drops exact repeats and caps the number of rows per hour;
--   * the admin panel reads ready-made totals from
--     public.visitor_stats_summary(), computed in SQL over every row.
--
-- Deploy together with the front end that calls track_visit(): the old
-- bundle's direct inserts are refused from here on.

-- ------------------------------------------------------------ table rights

drop policy if exists "Anyone can insert visitors" on public.visitors;

-- RLS does not cover TRUNCATE, and anon/authenticated had every privilege.
revoke all on table public.visitors from anon, authenticated;
-- Admins keep reading rows through "Admins can view visitor data".
grant select on table public.visitors to authenticated;

alter table public.visitors
  add constraint visitors_path_length check (char_length(path) between 1 and 200),
  add constraint visitors_country_length check (char_length(country) between 1 and 80),
  add constraint visitors_city_length check (city is null or char_length(city) <= 80),
  add constraint visitors_device_length check (device is null or char_length(device) <= 20),
  add constraint visitors_browser_length check (browser is null or char_length(browser) <= 20);

create index if not exists visitors_created_at_idx on public.visitors (created_at);

-- ------------------------------------------------------------- track_visit

create or replace function public.track_visit(
  p_path text,
  p_country text,
  p_city text default null,
  p_device text default null,
  p_browser text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text := left(nullif(btrim(p_path), ''), 200);
  v_country text := coalesce(left(nullif(btrim(p_country), ''), 80), 'Unknown');
  v_city text := left(nullif(btrim(p_city), ''), 80);
  v_device text := left(nullif(btrim(p_device), ''), 20);
  v_browser text := left(nullif(btrim(p_browser), ''), 20);
begin
  if v_path is null or left(v_path, 1) <> '/' then
    return;
  end if;

  -- The site gets a few dozen page views a month. Far above that is a
  -- script, not visitors: stop recording rather than let it fill the table.
  if (select count(*) from public.visitors
      where created_at > now() - interval '1 hour') >= 300 then
    return;
  end if;

  -- The same page, place and browser within two seconds is a double fire
  -- (double click, quick back-and-forth), not a second visit.
  if exists (
    select 1 from public.visitors
    where created_at > now() - interval '2 seconds'
      and path = v_path
      and country = v_country
      and city is not distinct from v_city
      and device is not distinct from v_device
      and browser is not distinct from v_browser
  ) then
    return;
  end if;

  insert into public.visitors (path, country, city, device, browser)
  values (v_path, v_country, v_city, v_device, v_browser);
end;
$$;

revoke all on function public.track_visit(text, text, text, text, text) from public;
grant execute on function public.track_visit(text, text, text, text, text) to anon;

-- --------------------------------------------------- visitor_stats_summary

-- Month boundaries follow p_tz (the admin's time zone), so a visit at 00:30
-- on the 1st in Madrid counts for the new month.
--
-- previous_month_same_period counts the previous month only up to the same
-- point in the month as today, so the comparison is like for like: on the
-- 5th it is days 1-5 against days 1-5, not 5 days against a whole month.
create or replace function public.visitor_stats_summary(p_tz text default 'Europe/Madrid')
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tz text := coalesce(nullif(p_tz, ''), 'Europe/Madrid');
  v_now_local timestamp;
  v_cur_start_local timestamp;
  v_prev_start_local timestamp;
  v_prev_end_local timestamp;
  v_first_month_local timestamp;
  v_total bigint;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  -- Reject unknown zone names up front with a clear error.
  perform now() at time zone v_tz;

  v_now_local := now() at time zone v_tz;
  v_cur_start_local := date_trunc('month', v_now_local);
  v_prev_start_local := v_cur_start_local - interval '1 month';
  v_prev_end_local := least(v_prev_start_local + (v_now_local - v_cur_start_local), v_cur_start_local);
  v_first_month_local := v_cur_start_local - interval '11 months';

  select count(*) into v_total from public.visitors;

  select jsonb_build_object(
    'total_visits', v_total,
    'current_month_visits', (
      select count(*) from public.visitors
      where created_at >= (v_cur_start_local at time zone v_tz)
    ),
    'previous_month_same_period', (
      select count(*) from public.visitors
      where created_at >= (v_prev_start_local at time zone v_tz)
        and created_at < (v_prev_end_local at time zone v_tz)
    ),
    -- Always the last 12 months, oldest first, empty months included.
    'monthly', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'month', to_char(m.month_start, 'YYYY-MM'),
               'visits', coalesce(c.visits, 0)
             ) order by m.month_start), '[]'::jsonb)
      from generate_series(v_first_month_local, v_cur_start_local, interval '1 month') as m(month_start)
      left join (
        select date_trunc('month', created_at at time zone v_tz) as month_start, count(*) as visits
        from public.visitors
        where created_at >= (v_first_month_local at time zone v_tz)
        group by 1
      ) c using (month_start)
    ),
    'countries', (
      select coalesce(jsonb_agg(jsonb_build_object('country', country, 'visits', visits)
                                order by visits desc, country), '[]'::jsonb)
      from (
        select country, count(*) as visits
        from public.visitors
        group by country
        order by visits desc, country
        limit 10
      ) t
    ),
    -- Percentages on the client are of all visits, not of the country.
    -- Rows without a known city are left out of the ranking.
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('city', city, 'country', country, 'visits', visits)
                                order by visits desc, city), '[]'::jsonb)
      from (
        select city, country, count(*) as visits
        from public.visitors
        where city is not null and btrim(city) <> '' and city <> 'Unknown'
        group by city, country
        order by visits desc, city
        limit 10
      ) t
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.visitor_stats_summary(text) from public;
-- Supabase also grants execute to anon directly, not through public.
revoke execute on function public.visitor_stats_summary(text) from anon;
grant execute on function public.visitor_stats_summary(text) to authenticated;

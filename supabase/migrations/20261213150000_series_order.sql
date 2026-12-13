-- Order numbered series ("Pool I", "Pool II", … "Pool XV") by their number.
--
-- Galleries used to sort by created_at only, so a series uploaded out of
-- order showed up shuffled. artworks_ordered exposes, for every artwork:
--   series_key     the title without its trailing roman numeral (and without
--                  a trailing "(…)" note), case- and accent-insensitive, so
--                  "Nordés II" and "Nordes III" are one series;
--   series_number  that numeral as an integer, or null (an unnumbered title
--                  such as "Filium aqua mater" sorts as the first of its series);
--   series_latest  the newest created_at in its series (same collection).
--
-- Clients order by series_latest desc, series_key, series_number nulls first,
-- created_at: series stay newest-first among themselves, as before, and each
-- series reads I, II, III…

create or replace function public.roman_to_int(numeral text)
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  values_ constant integer[] := array[1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  symbols constant text[] := array['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];
  rest text := numeral;
  total integer := 0;
  i integer;
begin
  if numeral !~ '^[IVXLCDM]+$' then
    return null;
  end if;
  for i in 1 .. array_length(values_, 1) loop
    while left(rest, length(symbols[i])) = symbols[i] loop
      total := total + values_[i];
      rest := substr(rest, length(symbols[i]) + 1);
    end loop;
  end loop;
  -- Reject things that only look like numerals ("IIII", "VX", "MIX…"):
  -- a valid numeral is consumed entirely in canonical order.
  if rest <> '' then
    return null;
  end if;
  return total;
end;
$$;

create or replace view public.artworks_ordered
with (security_invoker = true)
as
with parsed as (
  select
    a.*,
    regexp_replace(btrim(a.title), '\s*\([^)]*\)\s*$', '') as base_title
  from public.artworks a
),
numbered as (
  select
    p.*,
    public.roman_to_int(substring(p.base_title from '\s([IVXLCDM]+)$')) as series_number
  from parsed p
),
keyed as (
  select
    n.*,
    lower(translate(
      case
        when n.series_number is not null then regexp_replace(n.base_title, '\s+[IVXLCDM]+$', '')
        else n.base_title
      end,
      'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'
    )) as series_key
  from numbered n
)
select
  k.id, k.title, k.subtitle, k.collection, k.image_url, k.thumbnail_url,
  k.description, k.dimensions, k.technique, k.year, k.orientation,
  k.featured, k.show_in_gallery, k.for_sale, k.sale_type,
  k.original_available, k.original_price, k.print_price,
  k.created_at, k.updated_at,
  k.series_key,
  k.series_number,
  max(k.created_at) over (partition by k.collection, k.series_key) as series_latest
from keyed k;

comment on view public.artworks_ordered is
  'artworks plus series_key / series_number / series_latest for ordering numbered series. Read-only; write to public.artworks.';

grant select on public.artworks_ordered to anon, authenticated;
